
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const messages = document.getElementById("messages");
const welcome = document.getElementById("welcome");
const chatHistory = document.getElementById("chatHistory");

let conversationStarted = false;
let currentChatTitle = "";

function startConversation() {
  if (!conversationStarted) {
    conversationStarted = true;
    welcome.style.display = "none";
    messages.style.display = "flex";
  }
}
function addReplyActions(content, replyText) {
  const actions = document.createElement("div");
  actions.className = "message-actions";

  const copyButton = document.createElement("button");
  copyButton.className = "action-button";
  copyButton.type = "button";
  copyButton.textContent = "Copy";

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(replyText);
      copyButton.textContent = "Copied!";
    } catch (error) {
      copyButton.textContent = "Failed";
    }
    setTimeout(() => {
      copyButton.textContent = "Copy";
    }, 1500);
  });

  actions.appendChild(copyButton);
   const regenButton = document.createElement("button");
  regenButton.className = "action-button regenerate-button";
  regenButton.type = "button";
  regenButton.textContent = "Regenerate";
  regenButton.addEventListener("click", regenerateLastReply);
  actions.appendChild(regenButton);
  content.appendChild(actions);
}
function regenerateLastReply() {
  if (isGenerating) return;
  if (conversationHistory.length < 2) return;

  const lastUser = conversationHistory[conversationHistory.length - 2];
  if (!lastUser || lastUser.role !== "user") return;

  conversationHistory.splice(-2, 2);

  if (messages.lastElementChild) messages.lastElementChild.remove();
  if (messages.lastElementChild) messages.lastElementChild.remove();

  sendMessage(lastUser.text);
}
   function addCopyButtons(container) {
  container.querySelectorAll("pre").forEach((pre) => {
    const code = pre.querySelector("code");
    if (!code) return;

    const button = document.createElement("button");
    button.className = "copy-code";
    button.textContent = "Copy";

    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.innerText);
        button.textContent = "Copied!";
      } catch (error) {
        button.textContent = "Failed";
      }
      setTimeout(() => {
        button.textContent = "Copy";
      }, 1500);
    });

    pre.appendChild(button);
  });
}

function addMessage(text, sender) {
  startConversation();

  const message = document.createElement("div");
  message.className = `message ${sender}`;

  if (sender === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "J";
    message.appendChild(avatar);
  }

  const content = document.createElement("div");
  content.className = "message-content";
    if (sender === "assistant" && text !== "Thinking...") {
    content.innerHTML = DOMPurify.sanitize(marked.parse(text));
       addCopyButtons(content);
  } else {
    content.textContent = text;
  }

  message.appendChild(content);
  messages.appendChild(message);

  document.getElementById("chatArea").scrollTop =
    document.getElementById("chatArea").scrollHeight;
}
let conversationHistory = [];
let currentChatId = null;

function loadSavedChats() {
  try {
    return JSON.parse(localStorage.getItem("jenzeoChats")) || [];
  } catch (error) {
    return [];
  }
}

function saveCurrentChat() {
  if (conversationHistory.length === 0) return;

  if (!currentChatId) {
    currentChatId = Date.now().toString();
  }

  const chats = loadSavedChats();
  const existing = chats.find((chat) => chat.id === currentChatId);

  if (existing) {
    existing.history = conversationHistory;
  } else {
    chats.unshift({
      id: currentChatId,
      title: currentChatTitle,
      history: conversationHistory
    });
  }

  try {
    localStorage.setItem("jenzeoChats", JSON.stringify(chats.slice(0, 30)));
  } catch (error) {
    console.error("JENZEO could not save chat:", error);
  }
}
function renderChatList() {
  const chats = loadSavedChats();
  chatHistory.innerHTML = "";

  if (chats.length === 0) {
    chatHistory.textContent = "Your conversations will appear here.";
    return;
  }

  chats.forEach((chat) => {
    const item = document.createElement("div");
    item.className = "history-item";
    item.textContent = chat.title;
    item.addEventListener("click", () => openChat(chat.id));

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-chat";
    deleteButton.textContent = "×";
    deleteButton.title = "Delete chat";
    deleteButton.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteChat(chat.id);
    });

    item.appendChild(deleteButton);
    chatHistory.appendChild(item);
  });
}

function openChat(id) {
  const chat = loadSavedChats().find((c) => c.id === id);
  if (!chat) return;

  messages.innerHTML = "";
  conversationStarted = false;

  conversationHistory = chat.history;
  currentChatId = chat.id;
  currentChatTitle = chat.title;

  chat.history.forEach((item) => {
    addMessage(item.text, item.role === "user" ? "user" : "assistant");
  });
    document.getElementById("sidebar").classList.remove("open");
}

function deleteChat(id) {
  const chats = loadSavedChats().filter((chat) => chat.id !== id);

  try {
    localStorage.setItem("jenzeoChats", JSON.stringify(chats));
  } catch (error) {
    console.error("JENZEO could not delete chat:", error);
  }

  if (id === currentChatId) {
    newChat();
  }

  renderChatList();
}

let currentController = null;
let isGenerating = false;
const sendButton = document.getElementById("sendButton");

function setGenerating(state) {
  isGenerating = state;
  sendButton.textContent = state ? "■" : "↑";
  sendButton.setAttribute(
    "aria-label",
    state ? "Stop generating" : "Send message"
  );
}

function stopGenerating() {
  if (currentController) {
    currentController.abort();
  }
}
async function sendMessage(text) {
  const cleanText = text.trim();

  if (!cleanText) return;

  if (!currentChatTitle) {
    currentChatTitle = cleanText.slice(0, 35);
  }

    const image = selectedImage;
  selectedImage = null;
  photoButton.textContent = "📷";
  addMessage(image ? "📷 " + cleanText : cleanText, "user");

  userInput.value = "";
  userInput.style.height = "30px";

  // Show loading message
  addMessage("Thinking...", "assistant");

  const loadingMessage = messages.lastElementChild;
  const loadingContent = loadingMessage.querySelector(".message-content");

  currentController = new AbortController();
  setGenerating(true);
  let fullReply = "";

  try {
    const response = await fetch("/api/chat-stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: cleanText,
        history: conversationHistory,
        image: image
      }),
      signal: currentController.signal
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Something went wrong.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      fullReply += decoder.decode(value, { stream: true });
      loadingContent.innerHTML = DOMPurify.sanitize(marked.parse(fullReply));

      const chatArea = document.getElementById("chatArea");
      chatArea.scrollTop = chatArea.scrollHeight;
    }

    if (!fullReply.trim()) {
      throw new Error("Empty reply from server.");
    }

    addCopyButtons(loadingContent);
    addReplyActions(loadingContent, fullReply);

    conversationHistory.push({ role: "user", text: cleanText });
    conversationHistory.push({ role: "model", text: fullReply });
    saveCurrentChat();
    renderChatList();

  } catch (error) {
    if (error.name === "AbortError") {
      if (fullReply.trim()) {
        loadingContent.innerHTML = DOMPurify.sanitize(marked.parse(fullReply));
        addCopyButtons(loadingContent);
        addReplyActions(loadingContent, fullReply);

        conversationHistory.push({ role: "user", text: cleanText });
        conversationHistory.push({ role: "model", text: fullReply });
        saveCurrentChat();
        renderChatList();
      } else {
        loadingContent.textContent = "Stopped.";
      }
    } else {
      console.error("JENZEO Error:", error);

      loadingContent.textContent =
        "Sorry! JENZEO couldn't connect to its AI engine. Please try again.";
    }
  } finally {
    currentController = null;
    setGenerating(false);
  }
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (isGenerating) {
    stopGenerating();
    return;
  }

  sendMessage(userInput.value);
});

userInput.addEventListener("input", () => {
  userInput.style.height = "30px";
  userInput.style.height = Math.min(userInput.scrollHeight, 130) + "px";
});

userInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    if (isGenerating) return;
    chatForm.requestSubmit();
  }
});

// Suggestion buttons
document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt);
  });
});

// Start a fresh chat
function newChat() {
  messages.innerHTML = "";
  messages.style.display = "none";
  welcome.style.display = "block";

  conversationStarted = false;
  currentChatTitle = "";
  conversationHistory = [];
  currentChatId = null;
  userInput.value = "";
  userInput.focus();
    document.getElementById("sidebar").classList.remove("open");
}

document.getElementById("newChat").addEventListener("click", newChat);
document.getElementById("clearButton").addEventListener("click", newChat);

// Mobile sidebar
document.getElementById("menuButton").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

// Demo Explore button
document.getElementById("exploreButton").addEventListener("click", () => {
  alert("JENZEO Explore is planned for a future version.");
});
renderChatList();

// Photo attach
let selectedImage = null;

const photoInput = document.createElement("input");
photoInput.type = "file";
photoInput.accept = "image/*";
photoInput.hidden = true;

const photoButton = document.createElement("button");
photoButton.type = "button";
photoButton.textContent = "📷";
photoButton.title = "Add photo";
photoButton.style.cssText = "background:none;border:none;font-size:20px;cursor:pointer;";
photoButton.addEventListener("click", () => photoInput.click());
sendButton.before(photoButton, photoInput);

photoInput.addEventListener("change", async () => {
  const file = photoInput.files[0];
  if (!file) return;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    selectedImage = {
      mimeType: "image/jpeg",
      data: canvas.toDataURL("image/jpeg", 0.85).split(",")[1]
    };
    photoButton.textContent = "✅";
  } catch (error) {
    alert("Ye photo load nahi hui.");
  }

  photoInput.value = "";
});s