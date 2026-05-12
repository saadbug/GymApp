import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: 'AIzaSyBXK6Vf1s0Uwuuxlm7FSJJNatG4LoSWUGY',
  authDomain: 'ggapp-dad6c.firebaseapp.com',
  projectId: 'ggapp-dad6c',
  storageBucket: 'ggapp-dad6c.firebasestorage.app',
  messagingSenderId: '663016400689',
  appId: '1:663016400689:web:a501e79d355fd90e343210',
  measurementId: 'G-LSXJYXRCSX',
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export default app;
