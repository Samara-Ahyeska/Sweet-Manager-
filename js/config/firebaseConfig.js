// js/config/firebaseConfig.js
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyAhZPwuIm3PBs8xtG2dAk7l5Ebn8mlC45c',
  authDomain: 'sweetdreams-fdc25.firebaseapp.com',
  projectId: 'sweetdreams-fdc25',
  storageBucket: 'sweetdreams-fdc25.firebasestorage.app',
  messagingSenderId: '117920394943',
  appId: '1:117920394943:web:03fb951cf25929304fa00a',
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
