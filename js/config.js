// Keep the frontend and API on the same hostname so the admin session cookie works locally.
// Set window.BEAUTYBLOOM_API_URL before this file when using a deployed API.
window.BEAUTYBLOOM_API_URL = window.BEAUTYBLOOM_API_URL || `${window.location.protocol}//${window.location.hostname}:3000`;
