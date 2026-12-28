
import { initializeApp } from "firebase/app";
import {getAuth, GoogleAuthProvider} from "firebase/auth"
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
  authDomain: "demointerview-9681a.firebaseapp.com",
  projectId: "demointerview-9681a",
  storageBucket: "demointerview-9681a.firebasestorage.app",
  messagingSenderId: "458055116514",
  appId: "1:458055116514:web:74fa32e230e38167b5a0bb"
};


// Initialize Firebase
const app = initializeApp(firebaseConfig);

const auth = getAuth(app)

const provider = new GoogleAuthProvider()

export { auth , provider}