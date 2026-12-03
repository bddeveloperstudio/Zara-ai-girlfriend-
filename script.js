import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { 
    getAuth, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { 
    getFirestore, 
    doc, 
    setDoc, 
    getDoc, 
    updateDoc, 
    deleteDoc, 
    addDoc, 
    collection, 
    query, 
    where, 
    onSnapshot, 
    increment, 
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyCWUdpBQCJ2rYxadZakRXO3US_p3h2OF04",
    authDomain: "bd-developer-studio.firebaseapp.com",
    projectId: "bd-developer-studio",
    storageBucket: "bd-developer-studio.firebasestorage.app",
    messagingSenderId: "260900785093",
    appId: "1:260900785093:web:23e20a61107e94a9e019ac",
    measurementId: "G-D23YL406LK"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Admin Email
const ADMIN_EMAIL = "jszakir21@gmail.com";

// Global State
let currentUser = null;
let currentUserData = null;
let authMode = "login";
let isAdminView = false;
let activeTask = null;
let timerInterval = null;
let userSubmissions = [];

// Check Referral Parameter in URL (?ref=UID)
const urlParams = new URLSearchParams(window.location.search);
const refFromUrl = urlParams.get('ref');
if (refFromUrl) {
    localStorage.setItem('pendingRefCode', refFromUrl);
}

// Toast Helper
window.showToast = function(msg, color = '#10b981') {
    const toast = document.getElementById('toast');
    toast.innerText = msg;
    toast.style.borderLeftColor = color;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
};

// Switch Login / Signup Mode
window.switchAuthMode = function(mode) {
    authMode = mode;
    document.getElementById('tabLoginBtn').classList.toggle('active', mode === 'login');
    document.getElementById('tabSignupBtn').classList.toggle('active', mode === 'signup');
    document.getElementById('nameGroup').style.display = mode === 'signup' ? 'block' : 'none';
    document.getElementById('refCodeGroup').style.display = mode === 'signup' ? 'block' : 'none';
    document.getElementById('authSubmitBtn').innerHTML = mode === 'login' 
        ? '<i class="fa-solid fa-right-to-bracket"></i> লগইন করুন' 
        : '<i class="fa-solid fa-user-plus"></i> নতুন একাউন্ট খুলুন';

    if (mode === 'signup') {
        const savedRef = localStorage.getItem('pendingRefCode');
        if (savedRef) document.getElementById('authRefCode').value = savedRef;
    }
};

// Handle Login & Signup
window.handleAuthSubmit = async function(e) {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const btn = document.getElementById('authSubmitBtn');
    btn.disabled = true;

    try {
        if (authMode === 'signup') {
            const name = document.getElementById('authName').value.trim() || email.split('@')[0];
            const referredBy = document.getElementById('authRefCode').value.trim() || null;

            const userCred = await createUserWithEmailAndPassword(auth, email, password);
            const uid = userCred.user.uid;

            // Create User Document in Firestore (balance must start at 0 per Security Rules)
            await setDoc(doc(db, "users", uid), {
                name: name,
                email: email,
                balance: 0,
                referredBy: referredBy !== uid ? referredBy : null,
                role: email === ADMIN_EMAIL ? "admin" : "user",
                createdAt: serverTimestamp()
            });

            localStorage.removeItem('pendingRefCode');
            showToast("অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!");
        } else {
            await signInWithEmailAndPassword(auth, email, password);
            showToast("সফলভাবে লগইন হয়েছে!");
        }
    } catch (err) {
        showToast("ত্রুটি: " + err.message, "#ef4444");
    } finally {
        btn.disabled = false;
    }
};

// Logout
window.handleLogout = async function() {
    await signOut(auth);
    showToast("লগআউট সম্পন্ন হয়েছে।");
};

// Auth State Listener
onAuthStateChanged(auth, async (user) => {
    document.getElementById('loaderScreen').style.display = 'none';

    if (user) {
        currentUser = user;
        document.getElementById('authScreen').style.display = 'none';
        document.getElementById('mainApp').style.display = 'block';

        // Check Admin Access
        const isAdmin = user.email === ADMIN_EMAIL;
        document.getElementById('adminToggleBtn').style.display = isAdmin ? 'flex' : 'none';
        document.getElementById('userRoleBadge').innerText = isAdmin ? 'Super Admin' : 'Verified Member';

        // Set Referral Link
        const baseUrl = window.location.origin + window.location.pathname;
        document.getElementById('refLinkInput').value = `${baseUrl}?ref=${user.uid}`;
        document.getElementById('userUidDisplay').innerText = user.uid;

        // Listen to User Profile in Realtime
        onSnapshot(doc(db, "users", user.uid), async (docSnap) => {
            if (docSnap.exists()) {
                currentUserData = docSnap.data();
                document.getElementById('displayUserName').innerText = currentUserData.name;
                document.getElementById('displayUserEmail').innerText = currentUserData.email;
                const bal = Number(currentUserData.balance || 0).toFixed(2);
                document.getElementById('navBalance').innerText = bal;
                document.getElementById('statBalance').innerText = bal;
            } else {
                // Fallback profile creation if missing
                await setDoc(doc(db, "users", user.uid), {
                    name: user.email.split('@')[0],
                    email: user.email,
                    balance: 0,
                    referredBy: null,
                    role: isAdmin ? "admin" : "user",
                    createdAt: serverTimestamp()
                });
            }
        });

        loadRealtimeData(isAdmin);
    } else {
        currentUser = null;
        currentUserData = null;
        document.getElementById('mainApp').style.display = 'none';
        document.getElementById('authScreen').style.display = 'flex';
    }
});

// Load Realtime Firestore Collections
function loadRealtimeData(isAdmin) {
    // 1. User Submissions Listener
    const userSubQuery = query(collection(db, "submissions"), where("userId", "==", currentUser.uid));
    onSnapshot(userSubQuery, (snapshot) => {
        userSubmissions = [];
        let pendingTotal = 0;
        let approvedCount = 0;
        const subBody = document.getElementById('submissionHistoryBody');
        subBody.innerHTML = '';

        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            userSubmissions.push(data);
            if (data.status === 'Pending') pendingTotal += Number(data.reward);
            if (data.status === 'Approved') approvedCount++;

            const statusClass = data.status === 'Approved' ? 'status-approved' : (data.status === 'Rejected' ? 'status-rejected' : 'status-pending');
            subBody.innerHTML += `
                <tr>
                    <td>${data.taskTitle}</td>
                    <td>${data.proof}</td>
                    <td>৳${data.reward}</td>
                    <td><span class="status-pill ${statusClass}">${data.status}</span></td>
                </tr>
            `;
        });

        if (snapshot.empty) {
            subBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">এখনো কোনো কাজ জমা দেওয়া হয়নি</td></tr>';
        }

        document.getElementById('statPending').innerText = pendingTotal.toFixed(2);
        document.getElementById('statTasks').innerText = approvedCount;
        renderTasksList();
    });

    // 2. Tasks Listener
    onSnapshot(collection(db, "tasks"), (snapshot) => {
        window.allTasks = [];
        const adminTasksBody = document.getElementById('adminTasksBody');
        if (adminTasksBody) adminTasksBody.innerHTML = '';

        snapshot.forEach(docSnap => {
            const task = { id: docSnap.id, ...docSnap.data() };
            window.allTasks.push(task);

            if (isAdmin && adminTasksBody) {
                adminTasksBody.innerHTML += `
                    <tr>
                        <td>${task.title}</td>
                        <td>${task.category}</td>
                        <td>৳${task.reward}</td>
                        <td>
                            <button class="action-btn" style="background:#ef4444;color:white;" onclick="deleteTask('${task.id}')">Delete</button>
                        </td>
                    </tr>
                `;
            }
        });
        renderTasksList();
    });

    // 3. User Withdrawals Listener
    const userWQuery = query(collection(db, "withdrawals"), where("userId", "==", currentUser.uid));
    onSnapshot(userWQuery, (snapshot) => {
        const wBody = document.getElementById('withdrawHistoryBody');
        wBody.innerHTML = snapshot.empty ? '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">কোনো উইথড্র হিস্ট্রি নেই</td></tr>' : '';
        snapshot.forEach(docSnap => {
            const w = docSnap.data();
            const statusClass = w.status === 'Paid' ? 'status-approved' : 'status-pending';
            wBody.innerHTML += `
                <tr>
                    <td>${w.method}</td>
                    <td>${w.number}</td>
                    <td>৳${w.amount}</td>
                    <td><span class="status-pill ${statusClass}">${w.status}</span></td>
                </tr>
            `;
        });
    });

    // 4. Admin Global Listeners
    if (isAdmin) {
        onSnapshot(collection(db, "submissions"), (snapshot) => {
            const adminSubBody = document.getElementById('adminSubmissionsBody');
            adminSubBody.innerHTML = snapshot.empty ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">কোনো সাবমিশন নেই</td></tr>' : '';
            snapshot.forEach(docSnap => {
                const sub = docSnap.data();
                const id = docSnap.id;
                adminSubBody.innerHTML += `
                    <tr>
                        <td>${sub.userEmail}</td>
                        <td>${sub.taskTitle}</td>
                        <td><strong>${sub.proof}</strong></td>
                        <td>৳${sub.reward}</td>
                        <td>
                            ${sub.status === 'Pending' ? `
                                <button class="action-btn" style="background:#10b981;color:#022c22;" onclick="approveSubmission('${id}', '${sub.userId}', ${sub.reward})">Approve</button>
                                <button class="action-btn" style="background:#ef4444;color:white;" onclick="rejectSubmission('${id}')">Reject</button>
                            ` : `<span class="status-pill ${sub.status === 'Approved' ? 'status-approved' : 'status-rejected'}">${sub.status}</span>`}
                        </td>
                    </tr>
                `;
            });
        });

        onSnapshot(collection(db, "withdrawals"), (snapshot) => {
            const adminWBody = document.getElementById('adminWithdrawsBody');
            adminWBody.innerHTML = snapshot.empty ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">কোনো উইথড্র রিকোয়েস্ট নেই</td></tr>' : '';
            snapshot.forEach(docSnap => {
                const w = docSnap.data();
                const id = docSnap.id;
                adminWBody.innerHTML += `
                    <tr>
                        <td>${w.userEmail}</td>
                        <td>${w.method} - <strong>${w.number}</strong></td>
                        <td>৳${w.amount}</td>
                        <td><span class="status-pill ${w.status === 'Paid' ? 'status-approved' : 'status-pending'}">${w.status}</span></td>
                        <td>
                            ${w.status === 'Pending' 
                                ? `<button class="action-btn" style="background:#10b981;color:#022c22;" onclick="markWithdrawPaid('${id}', '${w.userId}', ${w.amount})">Mark Paid</button>` 
                                : 'Completed'}
                        </td>
                    </tr>
                `;
            });
        });
    }
}

// Render Tasks Cards
function renderTasksList() {
    const container = document.getElementById('taskListContainer');
    const tasks = window.allTasks || [];
    if (tasks.length === 0) {
        container.innerHTML = '<p style="color: var(--text-muted);">বর্তমানে কোনো টাস্ক নেই। অ্যাডমিন প্যানেল থেকে টাস্ক যোগ করুন।</p>';
        return;
    }

    container.innerHTML = '';
    tasks.forEach(task => {
        const isDone = userSubmissions.some(s => s.taskId === task.id);
        const badgeClass = task.category === 'youtube' ? 'badge-youtube' : (task.category === 'app' ? 'badge-app' : 'badge-web');

        container.innerHTML += `
            <div class="task-card">
                <div>
                    <div class="task-header">
                        <span class="task-badge ${badgeClass}">${task.category}</span>
                        <span class="task-reward">+ ৳${task.reward}</span>
                    </div>
                    <h3 class="task-title">${task.title}</h3>
                    <p class="task-desc">${task.desc}</p>
                </div>
                ${isDone 
                    ? `<button class="btn btn-disabled" disabled><i class="fa-solid fa-check-double"></i> জমা দেওয়া হয়েছে</button>`
                    : `<button class="btn btn-primary" onclick="openTaskModal('${task.id}')"><i class="fa-solid fa-play"></i> কাজ শুরু করুন</button>`
                }
            </div>
        `;
    });
}

// UI Navigation Controls
window.toggleAdminView = function() {
    isAdminView = !isAdminView;
    document.getElementById('userView').style.display = isAdminView ? 'none' : 'block';
    document.getElementById('adminView').style.display = isAdminView ? 'block' : 'none';
    document.getElementById('adminToggleBtn').innerHTML = isAdminView 
        ? '<i class="fa-solid fa-user"></i> <span>User View</span>' 
        : '<i class="fa-solid fa-crown"></i> <span>Admin Panel</span>';
};

window.switchTab = function(tabName, btn) {
    document.querySelectorAll('.section').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
    document.getElementById('tab-' + tabName).classList.add('active');
    btn.classList.add('active');
};

// Task Modal & Proof Submission
window.openTaskModal = function(taskId) {
    activeTask = (window.allTasks || []).find(t => t.id === taskId);
    if (!activeTask) return;

    document.getElementById('modalTaskTitle').innerText = activeTask.title;
    document.getElementById('modalTaskDesc').innerText = activeTask.desc;
    document.getElementById('modalTaskLink').href = activeTask.url;
    document.getElementById('timerBox').style.display = 'none';
    document.getElementById('proofForm').style.display = 'none';
    document.getElementById('proofInput').value = '';
    document.getElementById('taskModal').style.display = 'flex';
};

window.closeModal = function() {
    clearInterval(timerInterval);
    document.getElementById('taskModal').style.display = 'none';
};

window.startTaskTimer = function() {
    let sec = 8;
    const timerBox = document.getElementById('timerBox');
    const timerCount = document.getElementById('timerCount');
    timerBox.style.display = 'block';
    timerCount.innerText = sec;

    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        sec--;
        timerCount.innerText = sec;
        if (sec <= 0) {
            clearInterval(timerInterval);
            timerBox.style.display = 'none';
            document.getElementById('proofForm').style.display = 'block';
        }
    }, 1000);
};

window.submitTaskProof = async function(e) {
    e.preventDefault();
    const proofText = document.getElementById('proofInput').value.trim();
    if (!proofText || !activeTask) return;

    try {
        await addDoc(collection(db, "submissions"), {
            userId: currentUser.uid,
            userEmail: currentUser.email,
            taskId: activeTask.id,
            taskTitle: activeTask.title,
            reward: Number(activeTask.reward),
            proof: proofText,
            status: 'Pending',
            createdAt: serverTimestamp()
        });
        closeModal();
        showToast("প্রুফ জমা হয়েছে! অ্যাডমিন চেক করে ব্যালেন্স যোগ করবেন।");
    } catch (err) {
        showToast("সাবমিট ব্যর্থ হয়েছে: " + err.message, "#ef4444");
    }
};

// Copy Referral Link
window.copyRefLink = function() {
    const input = document.getElementById('refLinkInput');
    input.select();
    navigator.clipboard.writeText(input.value);
    showToast("রেফারেল লিংক কপি হয়েছে!");
};

// Withdraw Request
window.handleWithdraw = async function(e) {
    e.preventDefault();
    const method = document.getElementById('payMethod').value;
    const number = document.getElementById('payNumber').value.trim();
    const amount = Number(document.getElementById('payAmount').value);
    const currentBal = Number(currentUserData?.balance || 0);

    if (amount > currentBal) {
        showToast("আপনার একাউন্টে পর্যাপ্ত ব্যালেন্স নেই!", "#ef4444");
        return;
    }

    try {
        await addDoc(collection(db, "withdrawals"), {
            userId: currentUser.uid,
            userEmail: currentUser.email,
            method: method,
            number: number,
            amount: amount,
            status: 'Pending',
            createdAt: serverTimestamp()
        });
        e.target.reset();
        showToast("উইথড্র রিকোয়েস্ট পাঠানো হয়েছে! অ্যাডমিন পেমেন্ট করলে ব্যালেন্স সমন্বয় হবে।");
    } catch (err) {
        showToast("ত্রুটি: " + err.message, "#ef4444");
    }
};

// ================= ADMIN FUNCTIONS =================
window.addNewTask = async function(e) {
    e.preventDefault();
    try {
        await addDoc(collection(db, "tasks"), {
            title: document.getElementById('newTaskTitle').value.trim(),
            category: document.getElementById('newTaskCat').value,
            reward: Number(document.getElementById('newTaskReward').value),
            url: document.getElementById('newTaskUrl').value.trim(),
            desc: document.getElementById('newTaskDesc').value.trim(),
            createdAt: serverTimestamp()
        });
        e.target.reset();
        showToast("নতুন টাস্ক লাইভ হয়েছে!");
    } catch (err) {
        showToast("টাস্ক যোগ ব্যর্থ: " + err.message, "#ef4444");
    }
};

window.deleteTask = async function(taskId) {
    if (!confirm("আপনি কি এই টাস্কটি ডিলিট করতে চান?")) return;
    await deleteDoc(doc(db, "tasks", taskId));
    showToast("টাস্ক ডিলিট করা হয়েছে।", "#ef4444");
};

window.approveSubmission = async function(subId, targetUserId, rewardAmount) {
    try {
        await updateDoc(doc(db, "submissions", subId), { status: 'Approved' });

        // Add Balance to Worker
        const userRef = doc(db, "users", targetUserId);
        await updateDoc(userRef, { balance: increment(Number(rewardAmount)) });

        // Check Referrer & Pay 20% Commission
        const userSnap = await getDoc(userRef);
        if (userSnap.exists() && userSnap.data().referredBy) {
            const refUid = userSnap.data().referredBy;
            const commission = Number((rewardAmount * 0.20).toFixed(2));
            if (commission > 0) {
                const refUserRef = doc(db, "users", refUid);
                const refSnap = await getDoc(refUserRef);
             