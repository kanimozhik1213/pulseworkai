
import { useState, useRef, useEffect } from "react";
import {
  Bot,
  X,
  Send,
  Sparkles,
  LoaderCircle,
  MessageCircle,
} from "lucide-react";
import "./AIChatbot.css";

const API_URL = "https://pulseworkai-final.onrender.com/api";
const TOKEN_KEY = "pulseworks_token_v6";

export default function AIChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hi! 👋 Welcome to PulseWorks AI. I'm your AI assistant. How can I help you today?",
    },
  ]);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  const sendMessage = async (e) => {
    e.preventDefault();

    const userMessage = message.trim();

    if (!userMessage || loading) return;

    const token = localStorage.getItem(TOKEN_KEY);

    if (!token) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Please log in again to use the AI assistant.",
        },
      ]);
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        role: "user",
        content: userMessage,
      },
    ]);

    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: userMessage,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to get AI response."
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.response,
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: error.message || "Something went wrong.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ai-chatbot-container">
      {isOpen && (
        <div className="ai-chat-window">
          <div className="ai-chat-header">
            <div className="ai-chat-header-info">
              <div className="ai-chat-avatar">
                <Bot size={23} />
              </div>

              <div>
                <h3>PulseWorks AI</h3>
                <span>
                  <span className="ai-online-dot"></span>
                  AI Assistant
                </span>
              </div>
            </div>

            <button
              className="ai-close-button"
              onClick={() => setIsOpen(false)}
              aria-label="Close chatbot"
            >
              <X size={21} />
            </button>
          </div>

          <div className="ai-chat-messages">
            <div className="ai-welcome-label">
              <Sparkles size={14} />
              Your productivity assistant
            </div>

            {messages.map((item, index) => (
              <div
                key={index}
                className={`ai-message-row ${
                  item.role === "user" ? "user-row" : "bot-row"
                }`}
              >
                {item.role === "assistant" && (
                  <div className="ai-small-avatar">
                    <Bot size={16} />
                  </div>
                )}

                <div
                  className={`ai-message ${
                    item.role === "user"
                      ? "user-message"
                      : "bot-message"
                  }`}
                >
                  {item.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="ai-message-row bot-row">
                <div className="ai-small-avatar">
                  <Bot size={16} />
                </div>

                <div className="ai-message bot-message ai-typing">
                  <LoaderCircle size={16} className="ai-spinner" />
                  Thinking...
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <form
            className="ai-chat-input-area"
            onSubmit={sendMessage}
          >
            <input
              type="text"
              placeholder="Ask me anything..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={loading}
            />

            <button
              type="submit"
              disabled={!message.trim() || loading}
              aria-label="Send message"
            >
              <Send size={18} />
            </button>
          </form>

          <div className="ai-chat-footer">
            Powered by Gemini AI
          </div>
        </div>
      )}

      <button
        className={`ai-chat-toggle ${isOpen ? "chat-open" : ""}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? "Close AI assistant" : "Open AI assistant"}
      >
        {isOpen ? (
          <X size={25} />
        ) : (
          <MessageCircle size={27} />
        )}
      </button>
    </div>
  );
}
