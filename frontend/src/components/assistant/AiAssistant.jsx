import { useEffect, useRef, useState } from 'react'
import { askAgent } from '../../services/api'
import MarkdownMessage from './MarkdownMessage'
import './AiAssistant.css'

const EXAMPLE_QUESTIONS = [
  'What are my top five products?',
  'Compare revenue across all outlets.',
  'Which category generates the most revenue?',
  'Summarise overall sales performance.',
]

let nextMessageId = 1

function createMessage(role, content) {
  return {
    id: `msg-${nextMessageId++}`,
    role,
    content,
  }
}

function AiAssistant({ messages, onMessagesChange }) {
  const [inputValue, setInputValue] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [errorInfo, setErrorInfo] = useState(null)
  const inFlightRef = useRef(false)
  const messagesEndRef = useRef(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSending, errorInfo])

  async function submitPrompt(rawPrompt, { appendUserMessage = true } = {}) {
    const prompt = typeof rawPrompt === 'string' ? rawPrompt.trim() : ''
    if (!prompt || inFlightRef.current) return

    inFlightRef.current = true
    setIsSending(true)
    setErrorInfo(null)

    if (appendUserMessage) {
      setInputValue('')
      onMessagesChange((prev) => [...prev, createMessage('user', prompt)])
    }

    try {
      const response = await askAgent(prompt)
      const answer =
        typeof response?.answer === 'string' && response.answer.trim()
          ? response.answer.trim()
          : 'No response generated.'

      onMessagesChange((prev) => [...prev, createMessage('assistant', answer)])
    } catch (err) {
      setErrorInfo({
        prompt,
        message: err?.message || 'Unable to get a response from the AI assistant.',
      })
    } finally {
      inFlightRef.current = false
      setIsSending(false)
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault()
    submitPrompt(inputValue)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitPrompt(inputValue)
    }
  }

  function handleExampleClick(question) {
    submitPrompt(question)
  }

  function handleRetry() {
    if (!errorInfo?.prompt) return
    submitPrompt(errorInfo.prompt, { appendUserMessage: false })
  }

  const canSend = inputValue.trim().length > 0 && !isSending

  return (
    <div className="assistant-page">
      <header className="assistant-header">
        <div className="assistant-heading">
          <h1 className="assistant-title">AI Assistant</h1>
          <p className="assistant-subtitle">
            Ask CaféIQ questions about sales performance, outlets, categories, and top-selling
            items.
          </p>
        </div>
        <span className="assistant-tag">Gemini-Powered</span>
      </header>

      <main className="assistant-main">
        <section className="assistant-card" aria-label="AI Assistant conversation">
          {/* Scrollable conversation area */}
          <div className="assistant-messages" role="log" aria-live="polite">
            {/* Welcome block and starter questions */}
            <div className="assistant-welcome">
              <div className="assistant-avatar" aria-hidden="true">
                CQ
              </div>
              <div className="assistant-welcome-body">
                <p className="assistant-welcome-title">
                  Welcome to the CaféIQ AI Assistant
                </p>
                <p className="assistant-welcome-text">
                  Ask a question in plain English and I will query your cleaned café sales data
                  before answering. Messages stay available while this session remains open and
                  reset when you refresh the page.
                </p>

                <div className="assistant-examples" aria-label="Example questions">
                  {EXAMPLE_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      className="assistant-example-btn"
                      onClick={() => handleExampleClick(question)}
                      disabled={isSending}
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Session conversation messages */}
            {messages.map((message) => (
              <div
                key={message.id}
                className={`chat-row chat-row--${message.role}`}
              >
                {message.role === 'assistant' && (
                  <span className="chat-avatar" aria-hidden="true">
                    CQ
                  </span>
                )}
                <div className={`chat-bubble chat-bubble--${message.role}`}>
                  <span className="chat-role-label">
                    {message.role === 'user' ? 'You' : 'CaféIQ'}
                  </span>
                  {message.role === 'assistant' ? (
                    <MarkdownMessage content={message.content} />
                  ) : (
                    <p className="chat-content">{message.content}</p>
                  )}
                </div>
              </div>
            ))}

            {/* Loading / typing indicator */}
            {isSending && (
              <div className="chat-row chat-row--assistant" role="status">
                <span className="chat-avatar" aria-hidden="true">
                  CQ
                </span>
                <div className="chat-bubble chat-bubble--assistant chat-bubble--typing">
                  <span className="typing-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className="typing-label">Analysing your sales data…</span>
                </div>
              </div>
            )}

            {/* Inline error banner with retry */}
            {errorInfo && !isSending && (
              <div className="assistant-error" role="alert">
                <p className="assistant-error-text">{errorInfo.message}</p>
                <button
                  type="button"
                  className="assistant-retry-btn"
                  onClick={handleRetry}
                >
                  Retry
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <form className="assistant-composer" onSubmit={handleFormSubmit}>
            <label htmlFor="assistant-prompt-input" className="visually-hidden">
              Ask a question about CaféIQ sales
            </label>
            <textarea
              id="assistant-prompt-input"
              className="assistant-input"
              rows={2}
              placeholder="Ask about revenue, outlets, categories, or top products… (Enter to send, Shift+Enter for new line)"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
            />
            <button
              type="submit"
              className="assistant-send-btn"
              disabled={!canSend}
            >
              {isSending ? 'Sending…' : 'Send'}
            </button>
          </form>
        </section>
      </main>
    </div>
  )
}

export default AiAssistant
