import { useState, useRef, useEffect } from 'react'
import { callAIAgent } from '@/utils/aiAgent'
import { KnowledgeBaseUpload } from '@/components/KnowledgeBaseUpload'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import {
  Search,
  Send,
  FileText,
  ChevronRight,
  ChevronLeft,
  Loader2,
  AlertCircle,
  CheckCircle,
  BookOpen,
  Sparkles,
} from 'lucide-react'

// ============================================================================
// Constants & Types
// ============================================================================

const AGENT_ID = '6971116cd6d0dcaec1118a3c'
const RAG_ID = '6971115857f90ab8a46ea95d'

interface Source {
  document?: string
  page?: number
  quote?: string
  excerpt?: string
}

interface AgentResult {
  answer: string
  sources: Source[]
  cross_document_synthesis: string
  confidence: number
  information_found: boolean
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  result?: AgentResult
  timestamp: Date
}

// ============================================================================
// Sub-components
// ============================================================================

function SearchBar({
  value,
  onChange,
  onSubmit,
  loading,
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  loading: boolean
  disabled: boolean
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (value.trim() && !loading) {
        onSubmit()
      }
    }
  }

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`
    }
  }, [value])

  return (
    <div className="flex gap-3 items-end">
      <div className="flex-1 relative">
        <Search className="absolute left-4 top-4 h-5 w-5 text-gray-400" />
        <Textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything about your documents..."
          disabled={disabled || loading}
          className="pl-12 pr-4 py-3 min-h-[56px] max-h-[200px] resize-none bg-white border-gray-200 focus:border-[#4361ee] focus:ring-2 focus:ring-[#4361ee]/20 text-base"
        />
      </div>
      <Button
        onClick={onSubmit}
        disabled={!value.trim() || loading || disabled}
        size="lg"
        className="h-14 px-6 bg-[#4361ee] hover:bg-[#3651de] text-white"
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <Send className="h-5 w-5" />
        )}
      </Button>
    </div>
  )
}

function QuoteBlock({ quote, source }: { quote: string; source?: string }) {
  return (
    <div className="my-4 border-l-4 border-[#4361ee] bg-gray-50 pl-4 pr-4 py-3 rounded-r-md">
      <p className="italic text-gray-700 text-sm leading-relaxed">"{quote}"</p>
      {source && (
        <p className="text-xs text-gray-500 mt-2 font-medium">— {source}</p>
      )}
    </div>
  )
}

function CitationChip({
  document,
  page,
  onClick,
}: {
  document: string
  page?: number
  onClick?: () => void
}) {
  return (
    <Badge
      variant="outline"
      className="cursor-pointer hover:bg-gray-100 transition-colors text-xs font-normal px-2 py-1 border-gray-300"
      onClick={onClick}
    >
      <FileText className="h-3 w-3 mr-1" />
      {document}
      {page !== undefined && ` (p.${page})`}
    </Badge>
  )
}

function NotFoundBanner() {
  return (
    <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
      <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
      <div className="flex-1">
        <h4 className="text-sm font-semibold text-amber-900">
          No Information Found
        </h4>
        <p className="text-sm text-amber-700 mt-1">
          The requested information was not found in your knowledge base. Try uploading more
          documents or rephrasing your question.
        </p>
      </div>
    </div>
  )
}

function ConfidenceIndicator({ confidence }: { confidence: number }) {
  const percentage = Math.round(confidence * 100)
  const color =
    percentage >= 70 ? 'text-green-600' : percentage >= 40 ? 'text-yellow-600' : 'text-red-600'

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Confidence:</span>
      <span className={cn('font-semibold', color)}>{percentage}%</span>
    </div>
  )
}

function MessageBubble({
  message,
  onSourceClick,
}: {
  message: Message
  onSourceClick: (source: Source) => void
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end mb-4">
        <div className="max-w-[80%] bg-[#4361ee] text-white rounded-2xl rounded-tr-sm px-5 py-3">
          <p className="text-sm leading-relaxed">{message.content}</p>
        </div>
      </div>
    )
  }

  const result = message.result

  return (
    <div className="mb-6">
      <Card className="shadow-sm border-gray-200">
        <CardContent className="p-6">
          {result?.information_found === false ? (
            <NotFoundBanner />
          ) : (
            <>
              {/* Main Answer */}
              <div className="prose prose-sm max-w-none">
                <p className="text-gray-800 leading-relaxed whitespace-pre-wrap">
                  {result?.answer || message.content}
                </p>
              </div>

              {/* Quotes */}
              {result?.sources &&
                result.sources.length > 0 &&
                result.sources.map((source, idx) =>
                  source.quote ? (
                    <QuoteBlock
                      key={idx}
                      quote={source.quote}
                      source={
                        source.document
                          ? `${source.document}${source.page ? `, page ${source.page}` : ''}`
                          : undefined
                      }
                    />
                  ) : null
                )}

              {/* Cross-document synthesis */}
              {result?.cross_document_synthesis && (
                <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-100">
                  <div className="flex items-start gap-2">
                    <Sparkles className="h-4 w-4 text-blue-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-blue-900 mb-1">
                        Cross-Document Insights
                      </h4>
                      <p className="text-sm text-blue-700 leading-relaxed">
                        {result.cross_document_synthesis}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Citations */}
              {result?.sources && result.sources.length > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-gray-500 font-medium">Sources:</span>
                    {result.sources.map((source, idx) =>
                      source.document ? (
                        <CitationChip
                          key={idx}
                          document={source.document}
                          page={source.page}
                          onClick={() => onSourceClick(source)}
                        />
                      ) : null
                    )}
                  </div>
                </div>
              )}

              {/* Confidence */}
              {result?.confidence !== undefined && result.confidence > 0 && (
                <div className="mt-4 flex items-center gap-3">
                  <ConfidenceIndicator confidence={result.confidence} />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function SourcePanel({
  source,
  onClose,
}: {
  source: Source | null
  onClose: () => void
}) {
  if (!source) return null

  return (
    <div className="h-full flex flex-col bg-white border-l border-gray-200">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200">
        <h3 className="font-semibold text-gray-900 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#4361ee]" />
          Source Details
        </h3>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          {source.document && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">
                Document
              </h4>
              <p className="text-sm font-medium text-gray-900">{source.document}</p>
            </div>
          )}

          {source.page !== undefined && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Page</h4>
              <p className="text-sm text-gray-900">Page {source.page}</p>
            </div>
          )}

          {source.quote && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Quote</h4>
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                <p className="text-sm text-gray-700 italic leading-relaxed">
                  "{source.quote}"
                </p>
              </div>
            </div>
          )}

          {source.excerpt && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">
                Context
              </h4>
              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                <p className="text-sm text-gray-700 leading-relaxed">{source.excerpt}</p>
              </div>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

function EmptyState({ documentCount }: { documentCount: number }) {
  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="text-center max-w-md">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-[#4361ee] to-[#3651de] rounded-2xl mb-4">
          <Search className="h-8 w-8 text-white" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Knowledge Search
        </h2>
        <p className="text-gray-500 mb-6">
          {documentCount > 0
            ? `Search across ${documentCount} document${documentCount !== 1 ? 's' : ''} in your knowledge base`
            : 'Upload documents to get started with intelligent search'}
        </p>
        {documentCount === 0 && (
          <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 px-4 py-2 rounded-lg">
            <AlertCircle className="h-4 w-4" />
            <span>Upload at least one document to begin searching</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// Main Component
// ============================================================================

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [documentCount, setDocumentCount] = useState(0)
  const [selectedSource, setSelectedSource] = useState<Source | null>(null)
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const sessionIdRef = useRef(`session-${Date.now()}`)

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSearch = async () => {
    if (!input.trim() || loading) return

    const userMessage: Message = {
      id: `msg-${Date.now()}-user`,
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const result = await callAIAgent(userMessage.content, AGENT_ID, {
        session_id: sessionIdRef.current,
      })

      const assistantMessage: Message = {
        id: `msg-${Date.now()}-assistant`,
        role: 'assistant',
        content:
          result.success && result.response.status === 'success'
            ? result.response.result.answer || 'No response'
            : result.response.message || 'An error occurred',
        result:
          result.success && result.response.status === 'success'
            ? result.response.result
            : undefined,
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, assistantMessage])
    } catch (error) {
      const errorMessage: Message = {
        id: `msg-${Date.now()}-error`,
        role: 'assistant',
        content: 'Failed to process your request. Please try again.',
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setLoading(false)
    }
  }

  const handleSourceClick = (source: Source) => {
    setSelectedSource(source)
    setSourcePanelOpen(true)
  }

  const handleUploadSuccess = (doc: { documentId?: string; documentCount?: number }) => {
    if (doc.documentCount !== undefined) {
      setDocumentCount((prev) => prev + 1)
    }
  }

  const handleDeleteSuccess = () => {
    setDocumentCount((prev) => Math.max(0, prev - 1))
  }

  return (
    <div className="h-screen flex flex-col bg-[#f5f7fa]">
      {/* Header */}
      <header className="bg-[#1a1a2e] text-white px-6 py-4 shadow-lg">
        <div className="flex items-center justify-between max-w-[2000px] mx-auto">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-[#4361ee] to-[#3651de] rounded-lg flex items-center justify-center">
              <Search className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Knowledge Search</h1>
              <p className="text-xs text-gray-400">Powered by AI</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle className="h-4 w-4 text-green-400" />
            <span className="text-sm text-gray-300">
              {documentCount} document{documentCount !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar - Document Management */}
        <aside className="w-80 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#4361ee]" />
              Knowledge Base
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Upload and manage your documents
            </p>
          </div>

          <ScrollArea className="flex-1 p-4">
            <KnowledgeBaseUpload
              ragId={RAG_ID}
              onUploadSuccess={handleUploadSuccess}
              onDeleteSuccess={handleDeleteSuccess}
            />
          </ScrollArea>
        </aside>

        {/* Center - Chat Interface */}
        <main className="flex-1 flex flex-col">
          {/* Messages Area */}
          <ScrollArea className="flex-1" ref={scrollRef}>
            <div className="max-w-4xl mx-auto px-6 py-8">
              {messages.length === 0 ? (
                <EmptyState documentCount={documentCount} />
              ) : (
                messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    onSourceClick={handleSourceClick}
                  />
                ))
              )}

              {loading && (
                <div className="flex items-center gap-3 text-gray-500 mb-4">
                  <Loader2 className="h-5 w-5 animate-spin text-[#4361ee]" />
                  <span className="text-sm">
                    Searching across {documentCount} document
                    {documentCount !== 1 ? 's' : ''}...
                  </span>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Search Input */}
          <div className="border-t border-gray-200 bg-white">
            <div className="max-w-4xl mx-auto px-6 py-4">
              <SearchBar
                value={input}
                onChange={setInput}
                onSubmit={handleSearch}
                loading={loading}
                disabled={documentCount === 0}
              />
              {documentCount === 0 && (
                <p className="text-xs text-amber-600 mt-2 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  Upload documents to enable search
                </p>
              )}
            </div>
          </div>
        </main>

        {/* Right Panel - Source Details */}
        <aside
          className={cn(
            'transition-all duration-300 ease-in-out bg-white',
            sourcePanelOpen ? 'w-96' : 'w-0 overflow-hidden'
          )}
        >
          {sourcePanelOpen && (
            <SourcePanel
              source={selectedSource}
              onClose={() => setSourcePanelOpen(false)}
            />
          )}
        </aside>
      </div>
    </div>
  )
}
