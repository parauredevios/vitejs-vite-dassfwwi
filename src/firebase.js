import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

// ⚠️ À REMPLACER PAR TES VRAIES CLÉS FIREBASE ⚠️
// Va sur console.firebase.google.com > Paramètres du projet > Général > Tes applications
const firebaseConfig = {
  apiKey: "AIzaSyCvcaF3nIMgb_SzZjmPXgl204VLWn1ZtRA",
  authDomain: "on-preferes.firebaseapp.com",
  databaseURL: "https://on-preferes-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "on-preferes",
  storageBucket: "on-preferes.firebasestorage.app",
  messagingSenderId: "315511150238",
  appId: "1:315511150238:web:dd7dba61c6a2cefdc8cd8f"
};

// Initialisation
const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);