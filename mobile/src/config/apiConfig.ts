export const DEFAULT_API_BASE_URL = 'https://blox-fruit-stock-api-4x4i.onrender.com';

export const API_URL_PRESETS = [
  { label: 'Render (24/7)', url: DEFAULT_API_BASE_URL },
  { label: 'Android Emulator', url: 'http://10.0.2.2:5099' },
  { label: 'Localhost', url: 'http://localhost:5099' },
] as const;
