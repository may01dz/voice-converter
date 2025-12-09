import React, { useState, useRef, useEffect } from 'react';
import { Upload, Play, Pause, Download, AlertCircle, Wand2, Edit3, RefreshCw, Mic, FileAudio, FileText, Globe, Languages, Loader2, Square, FileType } from 'lucide-react';
import Layout from './components/Layout';
import StepIndicator from './components/StepIndicator';
import { AppState, AVAILABLE_VOICES, VoicePersona, SecondaryLanguage, InputMode } from './types';
import { fileToBase64, decodeAudioData, audioBufferToWav } from './utils/audioUtils';
import { transcribeAudio, generateSpeech, extractTextFromPDF } from './services/geminiService';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [inputMode, setInputMode] = useState<InputMode>('AUDIO');
  const [file, setFile] = useState<File | null>(null);
  const [secondaryLang, setSecondaryLang] = useState<SecondaryLanguage>('French');
  const [transcript, setTranscript] = useState<string>('');
  const [selectedVoice, setSelectedVoice] = useState<VoicePersona>(VoicePersona.WISE_PROFESSOR);
  const [error, setError] = useState<string | null>(null);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  
  // Preview state
  const [previewVoiceId, setPreviewVoiceId] = useState<VoicePersona | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<VoicePersona | null>(null);
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);
  
  // Refs for audio playback
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimeRef = useRef<number>(0);
  const pausedAtRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  const handleModeChange = (mode: InputMode) => {
    if (mode !== inputMode) {
      setFile(null); // Clear file when switching modes
      setError(null);
      setInputMode(mode);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      // Note: Keep file size reasonable (< 20MB approx)
      if (selectedFile.size > 20 * 1024 * 1024) {
        setError("تنبيه: الملف كبير. تأكد من أن الاتصال بالإنترنت جيد.");
      } else {
        setError(null);
      }
      setFile(selectedFile);
    }
  };

  const startProcessing = async () => {
    if (!file) return;

    setAppState(AppState.TRANSCRIBING);
    setError(null);

    try {
      const base64 = await fileToBase64(file);
      let text = '';
      
      if (inputMode === 'AUDIO') {
        text = await transcribeAudio(base64, file.type, secondaryLang);
      } else {
        text = await extractTextFromPDF(base64, secondaryLang);
      }
      
      setTranscript(text);
      setAppState(AppState.REVIEW);
    } catch (err: any) {
      console.error(err);
      const errorMsg = inputMode === 'AUDIO' 
        ? "فشل في تحويل الصوت إلى نص. يرجى المحاولة مرة أخرى."
        : "فشل في استخراج النص من ملف PDF. تأكد من أن الملف قابل للقراءة.";
      setError(errorMsg);
      setAppState(AppState.ERROR);
    }
  };

  const startGeneration = async () => {
    if (!transcript) return;

    setAppState(AppState.GENERATING_AUDIO);
    setError(null);
    stopAudio();
    stopPreview();

    try {
        const audioData = await generateSpeech(transcript, selectedVoice);
        const buffer = await decodeAudioData(audioData);
        setAudioBuffer(buffer);
        
        const wavBlob = audioBufferToWav(buffer);
        const url = URL.createObjectURL(wavBlob);
        setGeneratedAudioUrl(url);
        
        setAppState(AppState.COMPLETED);
    } catch (err: any) {
      console.error(err);
      setError("فشل في توليد الصوت. يرجى المحاولة مرة أخرى.");
      setAppState(AppState.REVIEW); // Go back to review to try again
    }
  };

  const playAudio = () => {
    if (!audioBuffer) return;

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }

    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    
    const offset = pausedAtRef.current;
    source.start(0, offset);
    startTimeRef.current = ctx.currentTime - offset;
    
    sourceNodeRef.current = source;
    setIsPlaying(true);

    source.onended = () => {
      setIsPlaying(false);
      pausedAtRef.current = 0;
    };
  };

  const pauseAudio = () => {
    if (sourceNodeRef.current && audioContextRef.current) {
      sourceNodeRef.current.stop();
      pausedAtRef.current = audioContextRef.current.currentTime - startTimeRef.current;
      setIsPlaying(false);
    }
  };

  const stopAudio = () => {
      if (sourceNodeRef.current) {
          sourceNodeRef.current.stop();
      }
      pausedAtRef.current = 0;
      setIsPlaying(false);
  }

  const stopPreview = () => {
      if (previewSourceRef.current) {
          previewSourceRef.current.stop();
      }
      setPreviewVoiceId(null);
      setLoadingPreviewId(null);
  };

  const toggleVoicePreview = async (e: React.MouseEvent, voiceId: VoicePersona) => {
    e.stopPropagation();

    if (previewVoiceId === voiceId) {
        stopPreview();
        return;
    }

    stopPreview();
    setLoadingPreviewId(voiceId);

    try {
        const sampleText = "السلام عليكم، سأقوم بقراءة الدرس بهذا الصوت.";
        const audioData = await generateSpeech(sampleText, voiceId);
        
        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') await ctx.resume();

        const buffer = await decodeAudioData(audioData);
        
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        
        previewSourceRef.current = source;
        
        source.onended = () => {
            setPreviewVoiceId(null);
        };

        source.start();
        setLoadingPreviewId(null);
        setPreviewVoiceId(voiceId);

    } catch (error) {
        console.error("Preview failed", error);
        setLoadingPreviewId(null);
        setPreviewVoiceId(null);
    }
  };

  const resetApp = () => {
      setFile(null);
      setTranscript('');
      setAppState(AppState.IDLE);
      setGeneratedAudioUrl(null);
      setAudioBuffer(null);
      setError(null);
      stopAudio();
      stopPreview();
  };

  return (
    <Layout>
      <StepIndicator currentState={appState} />

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 rounded shadow-sm">
          <div className="flex items-center">
            <AlertCircle className="text-red-500 ml-2" />
            <p className="text-red-700 font-medium">{error}</p>
          </div>
        </div>
      )}

      {/* Phase 1: Upload & Language Settings */}
      {(appState === AppState.IDLE || appState === AppState.ERROR) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Right Column: Upload */}
          <div className="bg-white rounded-2xl shadow-lg p-6 flex flex-col">
             <div className="flex items-center gap-2 border-b pb-4 mb-6">
                <div className="bg-academic-100 p-2 rounded-full text-academic-700">
                    <Upload size={20} />
                </div>
                <h2 className="text-lg font-bold text-gray-800">1. رفع الملف</h2>
             </div>

             {/* Mode Selector Tabs */}
             <div className="flex p-1 bg-gray-100 rounded-xl mb-6">
                <button 
                  onClick={() => handleModeChange('AUDIO')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${inputMode === 'AUDIO' ? 'bg-white text-academic-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  <Mic size={16} />
                  تسجيل صوتي
                </button>
                <button 
                  onClick={() => handleModeChange('PDF')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${inputMode === 'PDF' ? 'bg-white text-academic-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  <FileText size={16} />
                  ملف PDF
                </button>
             </div>
             
             <label className="flex-grow flex flex-col justify-center w-full cursor-pointer group">
                <input 
                  type="file" 
                  accept={inputMode === 'AUDIO' ? "audio/*" : "application/pdf"}
                  onChange={handleFileChange}
                  className="hidden" 
                />
                <div className={`h-64 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-all duration-300 ${file ? 'border-academic-500 bg-academic-50' : 'border-gray-300 group-hover:border-academic-400 group-hover:bg-gray-50'}`}>
                   {file ? (
                     <>
                        {inputMode === 'AUDIO' ? <FileAudio size={48} className="text-academic-600 mb-4" /> : <FileType size={48} className="text-academic-600 mb-4" />}
                        <p className="text-lg font-bold text-academic-800 text-center px-4 break-words max-w-full">{file.name}</p>
                        <p className="text-sm text-academic-600 mt-2">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                        <span className="mt-4 text-xs text-academic-500 bg-white px-3 py-1 rounded-full shadow-sm">اضغط للتغيير</span>
                     </>
                   ) : (
                     <>
                        {inputMode === 'AUDIO' ? <Upload size={40} className="text-gray-400 mb-4 group-hover:text-academic-500" /> : <FileText size={40} className="text-gray-400 mb-4 group-hover:text-academic-500" />}
                        <p className="text-gray-500 font-medium group-hover:text-academic-700">
                          {inputMode === 'AUDIO' ? 'اضغط لرفع ملف صوتي' : 'اضغط لرفع ملف PDF'}
                        </p>
                        <p className="text-xs text-gray-400 mt-2 text-center px-8">
                          {inputMode === 'AUDIO' ? 'يفضل ملفات WAV. تأكد من وضوح الصوت.' : 'تأكد من أن النص واضح داخل الـ PDF.'}
                        </p>
                     </>
                   )}
                </div>
             </label>
          </div>

          {/* Left Column: Settings */}
          <div className="bg-white rounded-2xl shadow-lg p-6 flex flex-col">
             <div className="flex items-center gap-2 border-b pb-4 mb-6">
                <div className="bg-academic-100 p-2 rounded-full text-academic-700">
                    <Languages size={20} />
                </div>
                <h2 className="text-lg font-bold text-gray-800">2. إعدادات اللغة</h2>
             </div>

             <div className="space-y-6">
                <p className="text-gray-600 text-sm leading-relaxed">
                   يحتوي هذا التطبيق على ذكاء اصطناعي متقدم لاستخراج النصوص. 
                   لضمان كتابة المصطلحات العلمية بشكل صحيح، يرجى تحديد اللغة الإضافية المستخدمة في {inputMode === 'AUDIO' ? 'المحاضرة' : 'الملف'} بجانب العربية.
                </p>

                <div className="space-y-3">
                   <label className="block font-semibold text-gray-700">اللغة الأعجمية المرافقة:</label>
                   
                   <div 
                     onClick={() => setSecondaryLang('French')}
                     className={`p-4 rounded-xl border-2 cursor-pointer flex items-center gap-4 transition-all ${secondaryLang === 'French' ? 'border-academic-600 bg-academic-50' : 'border-gray-200 hover:border-academic-300'}`}
                   >
                     <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${secondaryLang === 'French' ? 'border-academic-600' : 'border-gray-300'}`}>
                        {secondaryLang === 'French' && <div className="w-2.5 h-2.5 rounded-full bg-academic-600"></div>}
                     </div>
                     <span className="font-bold text-gray-800">الفرنسية (Français)</span>
                   </div>

                   <div 
                     onClick={() => setSecondaryLang('English')}
                     className={`p-4 rounded-xl border-2 cursor-pointer flex items-center gap-4 transition-all ${secondaryLang === 'English' ? 'border-academic-600 bg-academic-50' : 'border-gray-200 hover:border-academic-300'}`}
                   >
                     <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${secondaryLang === 'English' ? 'border-academic-600' : 'border-gray-300'}`}>
                        {secondaryLang === 'English' && <div className="w-2.5 h-2.5 rounded-full bg-academic-600"></div>}
                     </div>
                     <span className="font-bold text-gray-800">الإنجليزية (English)</span>
                   </div>

                   <div 
                     onClick={() => setSecondaryLang('None')}
                     className={`p-4 rounded-xl border-2 cursor-pointer flex items-center gap-4 transition-all ${secondaryLang === 'None' ? 'border-academic-600 bg-academic-50' : 'border-gray-200 hover:border-academic-300'}`}
                   >
                     <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${secondaryLang === 'None' ? 'border-academic-600' : 'border-gray-300'}`}>
                        {secondaryLang === 'None' && <div className="w-2.5 h-2.5 rounded-full bg-academic-600"></div>}
                     </div>
                     <span className="font-bold text-gray-800">العربية فقط</span>
                   </div>
                </div>
             </div>

             <div className="mt-auto pt-8">
                <button 
                  onClick={startProcessing}
                  disabled={!file}
                  className={`w-full font-bold py-4 px-8 rounded-xl shadow-lg transform transition flex items-center justify-center gap-3 ${
                      !file 
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed' 
                      : 'bg-academic-600 hover:bg-academic-700 text-white hover:scale-[1.02]'
                  }`}
                >
                  <Wand2 size={22} />
                  {inputMode === 'AUDIO' ? 'بدء التحليل وكتابة النص' : 'استخراج النص من PDF'}
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Phase 2: Transcribing Spinner */}
      {appState === AppState.TRANSCRIBING && (
        <div className="bg-white rounded-2xl shadow-lg p-16 text-center max-w-2xl mx-auto">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-academic-600 mx-auto mb-6"></div>
          <h3 className="text-xl font-bold text-gray-800">
            {inputMode === 'AUDIO' ? 'جاري تحليل المحاضرة...' : 'جاري استخراج النص من الملف...'}
          </h3>
          <p className="text-gray-500 mt-2">
            يتم الآن معالجة المحتوى مع مراعاة المصطلحات 
            {secondaryLang === 'French' ? ' الفرنسية' : secondaryLang === 'English' ? ' الإنجليزية' : ''}.
          </p>
        </div>
      )}

      {/* Phase 3: Review & Voice Selection */}
      {(appState === AppState.REVIEW || appState === AppState.GENERATING_AUDIO) && (
         <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Transcript Column */}
            <div className="md:col-span-2 bg-white rounded-2xl shadow-lg p-6 flex flex-col h-[600px]">
               <div className="flex items-center justify-between mb-4 border-b pb-4">
                  <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <Edit3 size={18} />
                  مراجعة النص المستخرج
                  </h3>
                  <div className="flex gap-2">
                     <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full">قابل للتعديل</span>
                  </div>
               </div>
               <textarea 
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  disabled={appState === AppState.GENERATING_AUDIO}
                  className="flex-grow w-full p-4 border border-gray-200 rounded-lg focus:ring-2 focus:ring-academic-500 focus:border-transparent outline-none resize-none leading-loose text-lg text-gray-700 font-serif"
                  placeholder="سيظهر النص هنا..."
               />
            </div>

            {/* Settings Column */}
            <div className="bg-white rounded-2xl shadow-lg p-6 h-fit flex flex-col">
               <h3 className="text-lg font-bold text-gray-800 mb-6 border-b pb-4">اختيار الصوت الجديد</h3>
               
               <div className="space-y-3 overflow-y-auto max-h-[400px] pr-1 scrollbar-thin mb-6">
                  {AVAILABLE_VOICES.map((voice) => (
                  <div 
                     key={voice.id}
                     onClick={() => appState !== AppState.GENERATING_AUDIO && setSelectedVoice(voice.id)}
                     className={`p-3 rounded-lg border-2 cursor-pointer transition-all flex items-center gap-3 ${selectedVoice === voice.id ? 'border-academic-600 bg-academic-50 shadow-sm' : 'border-gray-100 hover:border-gray-200'} ${appState === AppState.GENERATING_AUDIO ? 'opacity-50 pointer-events-none' : ''}`}
                  >
                     <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${selectedVoice === voice.id ? 'border-academic-600' : 'border-gray-300'}`}>
                        {selectedVoice === voice.id && <div className="w-2 h-2 rounded-full bg-academic-600"></div>}
                     </div>
                     <div className="flex-grow">
                        <div className="flex items-center gap-2">
                           <span className={`font-bold ${selectedVoice === voice.id ? 'text-academic-900' : 'text-gray-700'}`}>{voice.name}</span>
                           <span className={`text-[10px] px-1.5 py-0.5 rounded ${voice.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'}`}>
                           {voice.gender === 'Male' ? 'ذكر' : 'أنثى'}
                           </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">{voice.description}</p>
                     </div>
                     
                     <button
                        onClick={(e) => toggleVoicePreview(e, voice.id)}
                        className="p-2 rounded-full hover:bg-white text-academic-600 transition-colors shadow-sm bg-gray-50 border border-gray-200 hover:border-academic-300"
                        disabled={appState === AppState.GENERATING_AUDIO}
                        title="استمع لنموذج"
                     >
                        {loadingPreviewId === voice.id ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : previewVoiceId === voice.id ? (
                            <Square size={16} fill="currentColor" />
                        ) : (
                            <Play size={16} fill="currentColor" />
                        )}
                     </button>
                  </div>
                  ))}
               </div>

               <button 
                  onClick={startGeneration}
                  disabled={appState === AppState.GENERATING_AUDIO || !transcript}
                  className={`w-full mt-auto bg-academic-600 hover:bg-academic-700 text-white font-bold py-3 rounded-xl shadow-md transition flex items-center justify-center gap-2 ${appState === AppState.GENERATING_AUDIO ? 'opacity-80 cursor-wait' : ''}`}
               >
                  {appState === AppState.GENERATING_AUDIO ? (
                     <>
                        <RefreshCw size={20} className="animate-spin" />
                        جاري إنتاج الصوت...
                     </>
                  ) : (
                     <>
                        <Mic size={20} />
                        إنتاج الملف الصوتي
                     </>
                  )}
               </button>
               
               {appState !== AppState.GENERATING_AUDIO && (
                  <button 
                  onClick={resetApp}
                  className="w-full mt-3 text-gray-500 hover:text-gray-700 text-sm py-2 flex items-center justify-center gap-1"
                  >
                  <RefreshCw size={14} />
                  إلغاء والبدء من جديد
                  </button>
               )}
            </div>
         </div>
      )}

      {/* Phase 4: Completed / Player */}
      {appState === AppState.COMPLETED && (
        <div className="bg-white rounded-2xl shadow-lg p-8 max-w-2xl mx-auto border-t-4 border-green-500 animate-fade-in">
          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Download size={36} />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">تم تجهيز المحاضرة بنجاح!</h2>
            <p className="text-gray-600">المحاضرة جاهزة الآن بصوت <span className="font-bold text-academic-700">{AVAILABLE_VOICES.find(v => v.id === selectedVoice)?.name}</span>.</p>
          </div>

          <div className="bg-gray-50 rounded-2xl p-8 flex flex-col items-center gap-8 border border-gray-100">
            {/* Player */}
            <div className="flex items-center gap-8 w-full justify-center">
              <button 
                onClick={isPlaying ? pauseAudio : playAudio}
                className="w-20 h-20 rounded-full bg-academic-600 hover:bg-academic-700 text-white flex items-center justify-center shadow-xl transition transform hover:scale-105 active:scale-95"
              >
                {isPlaying ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
              </button>
              
              <div className="flex-grow max-w-xs">
                 <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div className={`h-full bg-academic-500 transition-all duration-200 ${isPlaying ? 'animate-pulse' : ''}`} style={{ width: '100%' }}></div>
                 </div>
                 <div className="flex justify-between text-xs text-gray-400 mt-2">
                    <span>تشغيل</span>
                    <span>المحاضرة الجديدة</span>
                 </div>
              </div>
            </div>
            
            {generatedAudioUrl && (
              <a 
                href={generatedAudioUrl}
                download={`Lecture_Output_${selectedVoice}.wav`}
                className="w-full flex items-center justify-center gap-3 bg-white text-academic-700 font-bold border-2 border-academic-100 hover:border-academic-500 py-4 rounded-xl transition shadow-sm hover:shadow-md"
              >
                <Download size={20} />
                تحميل ملف المحاضرة (WAV)
              </a>
            )}
          </div>

          <button 
            onClick={resetApp}
            className="mt-8 w-full py-3 text-gray-400 hover:text-gray-600 text-sm hover:underline"
          >
            تحويل محاضرة أخرى
          </button>
        </div>
      )}
    </Layout>
  );
};

export default App;