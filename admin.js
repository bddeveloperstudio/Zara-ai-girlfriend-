
import { auth, db } from "./firebase.js";

import {
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  doc,
  setDoc,
  addDoc,
  collection,
  getDocs,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = id => document.getElementById(id);

const message = $("adminMessage");

function showMessage(text) {
  message.textContent = text;
}

// Admin permission check
onAuthStateChanged(auth, async user => {
  if (!user) {
    location.replace("index.html");
    return;
  }

  try {
    const token = await user.getIdTokenResult(true);

    if (token.claims.admin !== true) {
      showMessage("আপনার Admin অনুমতি নেই।");
      await signOut(auth);
      return;
    }

    showMessage("Admin Panel প্রস্তুত।");
    loadTasks();

  } catch (error) {
    showMessage("অনুমতি যাচাই করা যায়নি।");
  }
});

// Logout
$("logoutBtn").onclick = () => signOut(auth);

// Admin navigation
document.querySelectorAll("[data-page]").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll(".page").forEach(page => {
      page.classList.add("hidden");
    });

    document.querySelectorAll("[data-page]").forEach(item => {
      item.classList.remove("active");
    });

    $(button.dataset.page).classList.remove("hidden");
    button.classList.add("active");
  };
});

// Add Task
$("addTaskBtn").onclick = async () => {
  const title = $("taskTitle").value.trim();
  const description = $("taskDescription").value.trim();
  const reward = Number($("taskReward").value);
  const link = $("taskLink").value.trim();

  if (!title || !description || !Number.isFinite(reward) || reward <= 0) {
    showMessage("সঠিক Task তথ্য দিন।");
    return;
  }

  try {
    await addDoc(collection(db, "tasks"), {
      title,
      description,
      reward,
      link,
      active: true,
      createdAt: serverTimestamp()
    });

    $("taskTitle").value = "";
    $("taskDescription").value = "";
    $("taskReward").value = "";
    $("taskLink").value = "";

    showMessage("নতুন Task যোগ হয়েছে।");
    loadTasks();

  } catch (error) {
    showMessage("Task যোগ করা যায়নি।");
  }
};

// Load Tasks
async function loadTasks() {
  const list = $("taskList");
  list.replaceChildren();

  try {
    const snapshot = await getDocs(collection(db, "tasks"));

    snapshot.forEach(item => {
      const data = item.data();

      const card = document.createElement("div");
      card.className = "card";

      const title = document.createElement("h3");
      title.textContent = data.title || "Untitled";

      const reward = document.createElement("p");
      reward.textContent = "Reward: ৳" + (data.reward || 0);

      card.append(title, reward);
      list.appendChild(card);
    });

    $("totalTasks").textContent = snapshot.size;

  } catch (error) {
    showMessage("Task লোড করা যায়নি।");
  }
}

// Save Social Links
$("saveSocialBtn").onclick = async () => {
  try {
    const links = {
      facebook: $("facebookUrl").value.trim(),
      youtube: $("youtubeUrl").value.trim(),
      instagram: $("instagramUrl").value.trim(),
      telegram: $("telegramUrl").value.trim(),
      whatsapp: $("whatsappUrl").value.trim()
    };

    await setDoc(
      doc(db, "settings", "social"),
      links
    );

    showMessage("Social Links সংরক্ষিত হয়েছে।");

  } catch (error) {
    showMessage("Social Links সংরক্ষণ হয়নি।");
  }
};

// Save Website Settings
$("saveSettingsBtn").onclick = async () => {
  try {
    const settings = {
      siteName: $("siteName").value.trim(),
      logo: $("siteLogo").value.trim(),
      notice: $("siteNotice").value.trim()
    };

    await setDoc(
      doc(db, "settings", "website"),
      settings
    );

    showMessage("Website Settings সংরক্ষিত হয়েছে।");

  } catch (error) {
    showMessage("Settings সংরক্ষণ হয়নি।");
  }
};

// Save Advertisement Settings
$("saveAdBtn").onclick = async () => {
  const network = $("adNetwork").value;
  const position = $("adPosition").value;
  const enabled = $("adEnabled").checked;
  const code = $("adCode").value;

  try {
    const settings = {
      network,
      position,
      enabled,
      updatedAt: serverTimestamp()
    };

    if (network === "adsense" && enabled) {
      const client = code.match(/data-ad-client=["'](ca-pub-[0-9]+)["']/);
      const slot = code.match(/data-ad-slot=["']([0-9]+)["']/);

      if (!client || !slot) {
        showMessage("সঠিক AdSense Ad Unit Code দিন।");
        return;
      }

      settings.adClient = client[1];
      settings.adSlot = slot[1];
    }

    await setDoc(
      doc(db, "settings", "advertisement"),
      settings
    );

    showMessage("Advertisement Settings সংরক্ষিত হয়েছে।");

  } catch (error) {
    showMessage("Advertisement সংরক্ষণ হয়নি।");
  }
};
