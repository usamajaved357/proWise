// Which server the site talks to: true = live, false = a server on this computer.
// scripts: ./switch-env.sh live|local changes it here and in the extension.
export const SNAG_IS_LIVE = true;
export const API_URL = SNAG_IS_LIVE ? 'https://api.snagai.pro' : 'http://localhost:3000';
