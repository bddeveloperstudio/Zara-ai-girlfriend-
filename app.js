
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// HTML Elements
const authSection = document.getElementById("authSection");
const dashboard = document.getElementById("dashboard");

const nameInput = document.getElementById("name");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

const message = document.getElementById("authMessage");
const userName = document.getElementById("userName");
const balance = document.getElementById("balance");

// Signup
document.getElementById("signupBtn").onclick = async () => {
  const name = nameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!name || !email || !password) {
    message.textContent = "সব তথ্য পূরণ করুন।";
    return;
  }

  try {
    const result = await createUserWithEmailAndPassword(
      auth, email, password
    );

    await setDoc(doc(db, "users", result.user.uid), {
      name,
      email,
      balance: 0,
      role: "user",
      createdAt: serverTimestamp()
    });

    message.textContent = "অ্যাকাউন্ট তৈরি হয়েছে!";
  } catch (error) {
    message.textContent = "সমস্যা: " + error.message;
  }
};

// Login
document.getElementById("signinBtn").onclick = async () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    message.textContent = "ইমেইল ও পাসওয়ার্ড দিন।";
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
    message.textContent = "লগইন সফল হয়েছে!";
  } catch (error) {
    message.textContent = "লগইন ব্যর্থ: " + error.message;
  }
};

// Logout
document.getElementById("logoutBtn").onclick = async () => {
  await signOut(auth);
};

// Login button
document.getElementById("loginBtn").onclick = () => {
  authSection.scrollIntoView({ behavior: "smooth" });
};

// User Login Status
onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      const userRef = doc(db, "users", user.uid);
      let userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          name: user.displayName || "User",
          email: user.email,
          balance: 0,
          role: "user",
          createdAt: serverTimestamp()
        });

        userSnap = await getDoc(userRef);
      }

      const data = userSnap.data();

      authSection.classList.add("hidden");
      dashboard.classList.remove("hidden");

      userName.textContent = data.name || "User";
      balance.textContent = data.balance || 0;

    } catch (error) {
      message.textContent = "প্রোফাইল লোড হয়নি: " + error.message;
    }
  } else {
    dashboard.classList.add("hidden");
    authSection.classList.remove("hidden");
  }
});
