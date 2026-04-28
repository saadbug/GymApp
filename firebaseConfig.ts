import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBXK6Vf1s0Uwuuxlm7FSJJNatG4LoSWUGY",
  authDomain: "ggapp-dad6c.firebaseapp.com",
  projectId: "ggapp-dad6c",
  storageBucket: "ggapp-dad6c.firebasestorage.app",
  messagingSenderId: "663016400689",
  appId: "1:663016400689:web:a501e79d355fd90e343210"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

export const googleAuthConfig = {
  expoClientId: process.env.EXPO_PUBLIC_GOOGLE_EXPO_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
};