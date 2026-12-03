// Firebase web config. These values are public identifiers, not secrets.
// Access control is enforced by firestore.rules.
export const firebaseConfig = {
  apiKey: "AIzaSyBMvGBOu0DNPw6MpMqjzgo2FD0Gvi5BLqI",
  authDomain: "korean-100days.firebaseapp.com",
  projectId: "korean-100days",
  storageBucket: "korean-100days.firebasestorage.app",
  messagingSenderId: "212781301352",
  appId: "1:212781301352:web:ea9a15f3d8da4edfd405dd",
} as const;

export const PROJECT_ID = firebaseConfig.projectId;

// Set after the owner's first sign-in on /admin/ (plan Task 15, Step 7).
export const ADMIN_UID = "SET_AFTER_FIRST_LOGIN";
