export enum AppState {
  IDLE = 'IDLE',
  TRANSCRIBING = 'TRANSCRIBING', // Used for both Audio Transcription and PDF Text Extraction
  REVIEW = 'REVIEW',
  GENERATING_AUDIO = 'GENERATING_AUDIO',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export type SecondaryLanguage = 'French' | 'English' | 'None';
export type InputMode = 'AUDIO' | 'PDF';

export enum VoicePersona {
  WISE_PROFESSOR = 'Puck',    // Deep, authoritative
  SERIOUS_LECTURER = 'Charon', // Firm, clear
  INSPIRING_TEACHER = 'Kore',  // Female, engaging
  ENTHUSIASTIC_COACH = 'Fenrir', // Energetic
  CALM_NARRATOR = 'Zephyr',    // Soothing
  DIGNIFIED_RESEARCHER = 'Aoede', // Female, formal
  DISTINGUISHED_LECTURER = 'Callisto' // Female, clear
}

export interface VoiceOption {
  id: VoicePersona;
  name: string;
  description: string;
  gender: 'Male' | 'Female';
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  { id: VoicePersona.WISE_PROFESSOR, name: 'الأستاذ الحكيم', description: 'نبرة عميقة ورزينة، تناسب المحاضرات النظرية', gender: 'Male' },
  { id: VoicePersona.SERIOUS_LECTURER, name: 'المحاضر الأكاديمي', description: 'صوت قوي وجاد، ممتاز للشروحات العلمية', gender: 'Male' },
  { id: VoicePersona.INSPIRING_TEACHER, name: 'المعلمة الملهمة', description: 'نبرة واضحة ومشجعة، تناسب السرد القصصي', gender: 'Female' },
  { id: VoicePersona.DIGNIFIED_RESEARCHER, name: 'الباحثة الرصينة', description: 'صوت وقور وهادئ، مثالي للمحتوى الرسمي', gender: 'Female' },
  { id: VoicePersona.DISTINGUISHED_LECTURER, name: 'المحاضرة المتميزة', description: 'نبرة احترافية وواضحة جداً', gender: 'Female' },
  { id: VoicePersona.ENTHUSIASTIC_COACH, name: 'المدرب الحيوي', description: 'طاقة عالية، لجذب انتباه الطلاب', gender: 'Male' },
  { id: VoicePersona.CALM_NARRATOR, name: 'الراوي الهادئ', description: 'صوت مريح للأذن، للمراجعات الطويلة', gender: 'Male' },
];