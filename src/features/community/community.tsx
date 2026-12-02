import { Activity, Heart, MessageCircle, MoreHorizontal, Send, ThumbsUp } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BackButton } from '../../components/ui/back-button'
import { Button } from '../../components/ui/button'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import { CommunityComposer, WorkoutCard } from './workout-share'
import {
  communityAction, communityRpc, type CommunityAuthor, type CommunityComment, type CommunityPost,
} from './community-api'

const pageSize = 15
const dateFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' })
type Target = { id?: string; kind: 'delete' | 'report' }

function readFeed(workouts: boolean, postId?: string, before?: CommunityPost, signal?: AbortSignal) {
  return communityRpc<CommunityPost[]>('community_feed', {
    p_workout_only: workouts, p_post: postId ?? null,
    p_before: before?.created_at ?? null, p_before_id: before?.id ?? null,
  }, signal)
}

export function Community() {
  const { postId } = useParams()
  return <CommunityView key={postId ?? 'feed'} postId={postId} />
}

function CommunityView({ postId }: { postId?: string }) {
  const [workouts, setWorkouts] = useState(false)
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [more, setMore] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const loading = useRef(false)
  const [pageError, setPageError] = useState(false)
  const [requestId, setRequestId] = useState<string | null>(null)
  const generation = useRef(0)
  useEffect(() => {
    const request = new AbortController()
    const revision = ++generation.current
    void readFeed(workouts, postId, undefined, request.signal).then((data) => {
      if (request.signal.aborted || revision !== generation.current) return
      setPosts(data.slice(0, pageSize))
      setMore(data.length > pageSize)
      setStatus('ready')
    }).catch(() => { if (!request.signal.aborted) setStatus('error') })
    return () => request.abort()
  }, [workouts, postId, attempt])

  async function loadMore() {
    if (loading.current) return
    loading.current = true
    const revision = generation.current
    setLoadingMore(true)
    setPageError(false)
    try {
      const data = await readFeed(workouts, postId, posts.at(-1))
      if (revision !== generation.current) return
      setPosts((current) => [...current, ...data.slice(0, pageSize).filter((item) => !current.some((post) => post.id === item.id))])
      setMore(data.length > pageSize)
    } catch {
      if (revision === generation.current) setPageError(true)
    } finally {
      loading.current = false
      setLoadingMore(false)
    }
  }

  function replacePost(id: string, updated?: CommunityPost) {
    setPosts((current) => current.flatMap((post) => post.id !== id ? [post] : updated ? [updated] : []))
  }

  return <div className="community-page">
    <div className={postId ? 'page-heading back-heading' : 'page-heading'}>
      {postId && <BackButton to="/community" label="กลับไปชุมชน" />}
      <div><h1>{postId ? 'โพสต์ในชุมชน' : 'ชุมชน'}</h1>{!postId && <p>อัปเดตการฝึกและให้กำลังใจกัน</p>}</div>
    </div>
    {!postId && <>
      <section className="panel community-start" aria-label="สร้างโพสต์">
        <button className="community-start-field" onClick={() => setRequestId(crypto.randomUUID())}>วันนี้อยากแชร์อะไรบ้าง?</button>
        <div className="community-start-actions">
          <Button asChild variant="outline"><Link to="/history"><Activity size={17} aria-hidden="true" />แชร์ผลฝึก</Link></Button>
          <Button onClick={() => setRequestId(crypto.randomUUID())}>สร้างโพสต์</Button>
        </div>
      </section>
      <div className="community-filters" aria-label="กรองโพสต์">
        {[false, true].map((filter) => <Button key={String(filter)} variant={workouts === filter ? 'outline' : 'ghost'}
          aria-pressed={workouts === filter} onClick={() => {
            if (workouts === filter) return
            generation.current++
            setStatus('loading'); setPageError(false); setWorkouts(filter)
          }}>{filter ? 'ผลฝึก' : 'ทั้งหมด'}</Button>)}
      </div>
    </>}
    {status === 'loading' && <p role="status">กำลังโหลดโพสต์</p>}
    {status === 'error' && <div className="panel community-post">
      <p role="alert">โหลดโพสต์ไม่สำเร็จ</p>
      <Button variant="outline" onClick={() => { setStatus('loading'); setAttempt((value) => value + 1) }}>ลองอีกครั้ง</Button>
    </div>}
    {status === 'ready' && <>
      {posts.length === 0 && <p className="panel community-post">{postId ? 'ไม่พบโพสต์นี้' : workouts ? 'ยังไม่มีโพสต์ผลฝึก' : 'ยังไม่มีโพสต์ในชุมชน'}</p>}
      {posts.map((post) => <Post key={post.id} post={post} onChange={(updated) => replacePost(post.id, updated)} />)}
      {pageError && <p role="alert">โหลดโพสต์เพิ่มเติมไม่สำเร็จ</p>}
      {more && <Button variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? 'กำลังโหลด' : 'ดูโพสต์เพิ่มเติม'}</Button>}
    </>}
    {requestId && <CommunityComposer onClose={() => setRequestId(null)} onSave={async (body) => {
      await communityRpc<string>('community_publish', { p_body: body, p_session: null, p_request: requestId })
      setRequestId(null)
      setWorkouts(false)
      setStatus('loading')
      setAttempt((value) => value + 1)
    }} />}
  </div>
}

function Author({ author, date, edited }: { author: CommunityAuthor | null; date: string; edited: boolean }) {
  const [failed, setFailed] = useState<string | null>(null)
  const name = author?.name ?? 'สมาชิก Momo Fitt'
  return <div className="community-author">
    <span className="community-avatar" aria-hidden="true">
      {author?.avatar && author.avatar !== failed
        ? <img src={author.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(author.avatar)} />
        : Array.from(name.trim())[0]?.toUpperCase()}
    </span>
    <div><strong>{name}</strong><small><time dateTime={date}>{dateFormat.format(new Date(date))}</time>{edited && ' · แก้ไขแล้ว'}</small></div>
  </div>
}

function Post({ post, onChange }: { post: CommunityPost; onChange: (post?: CommunityPost) => void }) {
  const [editing, setEditing] = useState(false)
  const [target, setTarget] = useState<Target | null>(null)
  const [report, setReport] = useState('')
  const [feedback, setFeedback] = useState('')
  const [thread, setThread] = useState(false)
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState(false)
  const [dialogError, setDialogError] = useState('')
  const locked = useRef(false)

  async function change(save: () => Promise<unknown>, changesThread = false) {
    if (locked.current) throw new Error('Change pending')
    locked.current = true
    setPending(true)
    setFeedback('')
    try {
      await save()
      if (changesThread) setRevision((value) => value + 1)
      try {
        const [updated] = await readFeed(false, post.id)
        onChange(updated)
      } catch {
        setFeedback('บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณาเปิดหน้านี้อีกครั้ง')
      }
    } finally {
      locked.current = false
      setPending(false)
    }
  }

  function openTarget(kind: Target['kind'], id?: string) {
    setDialogError(''); setReport(''); setTarget({ kind, id })
  }

  async function confirmTarget() {
    if (!target || (target.kind === 'report' && !report.trim())) return
    setDialogError('')
    try {
      await change(() => communityAction(post.id, target.kind, { comment: target.id, body: report }), Boolean(target.id))
      setTarget(null)
      if (target.kind === 'report') setFeedback('ส่งรายงานแล้ว')
    } catch {
      setDialogError('ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง')
    }
  }

  return <article className="panel community-post">
    <div className="community-post-head">
      <Author author={post.author} date={post.created_at} edited={Boolean(post.edited_at)} />
      <details className="community-menu">
        <summary aria-label="ตัวเลือกโพสต์"><MoreHorizontal size={20} aria-hidden="true" /></summary>
        <div>
          <Link to={'/community/' + post.id}>เปิดโพสต์</Link>
          {post.own ? <>
            <Button variant="ghost" disabled={pending} onClick={() => setEditing(true)}>แก้ไขโพสต์</Button>
            <Button variant="ghost" disabled={pending} onClick={() => openTarget('delete')}>ลบโพสต์</Button>
          </> : <Button variant="ghost" disabled={pending} onClick={() => openTarget('report')}>รายงานโพสต์</Button>}
        </div>
      </details>
    </div>
    {post.body && <p className="community-body">{post.body}</p>}
    {post.workout && <WorkoutCard workout={post.workout} />}
    <div className="community-reactions">
      <Button variant="ghost" aria-pressed={post.liked} disabled={pending}
        onClick={() => void change(() => communityAction(post.id, 'like', { liked: !post.liked }))
          .catch(() => setFeedback('กดถูกใจไม่สำเร็จ กรุณาลองอีกครั้ง'))}>
        <Heart size={17} aria-hidden="true" />ถูกใจ {post.likes}
      </Button>
      <Button variant="ghost" aria-expanded={thread} onClick={() => setThread(!thread)}>
        <MessageCircle size={17} aria-hidden="true" />ความคิดเห็น {post.comments}
      </Button>
    </div>
    {feedback && <p className="sub" role="status">{feedback}</p>}
    {thread && <Thread postId={post.id} revision={revision} pending={pending} change={change} openTarget={openTarget} />}
    {editing && <CommunityComposer editing initialBody={post.body} existingWorkout={post.workout} onClose={() => setEditing(false)}
      onSave={async (body) => {
        await change(() => communityAction(post.id, 'edit', { body }))
        setEditing(false)
      }} />}
    {target && <ConfirmDialog title={target.kind === 'delete' ? target.id ? 'ลบความคิดเห็นหรือไม่?' : 'ลบโพสต์หรือไม่?' : 'รายงานเนื้อหา'}
      description={target.kind === 'delete' ? 'ข้อความนี้จะถูกนำออกจากชุมชน' : 'ระบุเหตุผลให้ผู้ดูแลตรวจสอบ'}
      confirmLabel={target.kind === 'delete' ? 'ลบ' : 'ส่งรายงาน'} pendingLabel="กำลังบันทึก"
      pending={pending} error={dialogError} onCancel={() => setTarget(null)} onConfirm={() => {
        if (target.kind === 'report' && !report.trim()) setDialogError('กรุณาระบุเหตุผล')
        else void confirmTarget()
      }}>
      {target.kind === 'report' && <textarea aria-label="เหตุผลที่รายงาน" maxLength={300} value={report}
        disabled={pending} onChange={(event) => setReport(event.target.value)} />}
    </ConfirmDialog>}
  </article>
}

type Change = (save: () => Promise<unknown>, changesThread?: boolean) => Promise<void>
type OpenTarget = (kind: Target['kind'], id?: string) => void

function Thread({ postId, revision, pending, change, openTarget }: {
  postId: string; revision: number; pending: boolean; change: Change; openTarget: OpenTarget
}) {
  const [items, setItems] = useState<CommunityComment[]>([])
  const [pages, setPages] = useState(1)
  const [more, setMore] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [editor, setEditor] = useState<{ comment: CommunityComment; kind: 'reply' | 'edit' } | null>(null)
  useEffect(() => {
    const request = new AbortController()
    void Promise.all(Array.from({ length: pages }, (_, index) =>
      communityRpc<CommunityComment[]>('community_thread', { p_post: postId, p_offset: index * pageSize }, request.signal),
    )).then((results) => {
      if (request.signal.aborted) return
      setMore(results.at(-1)!.filter((item) => !item.parent_id).length > pageSize)
      const visible = results.flatMap((result) => {
        const allowed = new Set(result.filter((item) => !item.parent_id).slice(0, pageSize).map((item) => item.id))
        return result.filter((item) => allowed.has(item.parent_id ?? item.id))
      })
      setItems(Array.from(new Map(visible.map((item) => [item.id, item])).values()))
      setStatus('ready')
    }).catch(() => { if (!request.signal.aborted) setStatus('error') })
    return () => request.abort()
  }, [postId, revision, pages, attempt])

  function add(body: string, requestId: string) {
    return change(() => communityAction(postId, 'comment', { body, request: requestId }), true)
  }

  function renderComment(item: CommunityComment) {
    return <Comment key={item.id} item={item} pending={pending} postId={postId} change={change} openTarget={openTarget}
      editor={editor?.comment.id === item.id ? editor.kind : null}
      onEditor={(kind) => setEditor(kind ? { comment: item, kind } : null)} />
  }

  return <section className="community-thread" aria-label="ความคิดเห็น">
    {status === 'loading' && <p role="status">กำลังโหลดความคิดเห็น</p>}
    {status === 'error' && <div><p role="alert">โหลดความคิดเห็นไม่สำเร็จ</p>
      <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>ลองอีกครั้ง</Button></div>}
    {status === 'ready' && items.length === 0 && <p>ยังไม่มีความคิดเห็น</p>}
    {items.filter((item) => !item.parent_id).map((item) => <div key={item.id}>
      {renderComment(item)}
      <div className="community-replies">{items.filter((child) => child.parent_id === item.id).map(renderComment)}</div>
    </div>)}
    {more && <Button variant="ghost" onClick={() => setPages((value) => value + 1)}>ดูความคิดเห็นเพิ่มเติม</Button>}
    <CommentInput label="เขียนความคิดเห็น" busy={pending} onSave={add} />
  </section>
}

function Comment({ item, postId, pending, change, openTarget, editor, onEditor }: {
  item: CommunityComment; postId: string; pending: boolean; change: Change; openTarget: OpenTarget
  editor: 'reply' | 'edit' | null; onEditor: (kind: 'reply' | 'edit' | null) => void
}) {
  const [error, setError] = useState(false)
  const menu = useRef<HTMLDetailsElement>(null)

  function selectAction(action: () => void) {
    if (menu.current) {
      menu.current.open = false
      menu.current.querySelector('summary')?.focus()
    }
    action()
  }

  if (item.body === null) return <p className="community-comment community-tombstone">ความคิดเห็นนี้ถูกลบแล้ว</p>
  return <div className="community-comment">
    <div className="community-post-head">
      <Author author={item.author} date={item.created_at} edited={Boolean(item.edited_at)} />
      {item.own && <details ref={menu} className="community-menu community-comment-menu">
        <summary aria-label="ตัวเลือกคอมเมนต์"><MoreHorizontal size={18} aria-hidden="true" /></summary>
        <div>
          <Button variant="ghost" disabled={pending}
            onClick={() => selectAction(() => onEditor(editor === 'edit' ? null : 'edit'))}>แก้ไข</Button>
          <Button variant="ghost" disabled={pending}
            onClick={() => selectAction(() => openTarget('delete', item.id))}>ลบ</Button>
        </div>
      </details>}
    </div>
    <p className="community-body">{item.body}</p>
    <div className="community-comment-actions">
      <button type="button" className="community-icon" aria-pressed={item.liked}
        aria-label={item.likes ? 'ถูกใจคอมเมนต์ · ' + item.likes : 'ถูกใจคอมเมนต์'} disabled={pending}
        onClick={() => {
          setError(false)
          void change(() => communityAction(postId, 'like', { comment: item.id, liked: !item.liked }), true).catch(() => setError(true))
        }}><ThumbsUp size={17} aria-hidden="true" /></button>
      {!item.parent_id && <Button variant="ghost" disabled={pending} onClick={() => onEditor(editor === 'reply' ? null : 'reply')}>ตอบกลับ</Button>}
      {!item.own && <Button variant="ghost" disabled={pending} onClick={() => openTarget('report', item.id)}>รายงาน</Button>}
    </div>
    {error && <p role="alert">กดถูกใจไม่สำเร็จ</p>}
    {editor && <CommentInput key={editor} label={editor === 'edit' ? 'แก้ไขคอมเมนต์' : 'ข้อความตอบกลับ'}
      initial={editor === 'edit' ? item.body : ''} busy={pending} onClose={() => onEditor(null)}
      onSave={(body, request) => change(() => communityAction(postId, editor === 'edit' ? 'edit' : 'comment', {
        comment: item.id, body, request,
      }), true)} />}
  </div>
}

function CommentInput({ label, initial = '', busy, onClose, onSave }: {
  label: string; initial?: string; busy: boolean; onClose?: () => void
  onSave: (value: string, request: string) => Promise<void>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(initial)
  const [error, setError] = useState(false)
  const request = useRef('')
  const autoFocus = Boolean(onClose)
  useEffect(() => { if (autoFocus) input.current?.focus() }, [autoFocus])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!value.trim() || busy) return
    setError(false)
    request.current ||= crypto.randomUUID()
    try {
      await onSave(value.trim(), request.current)
      request.current = ''
      if (onClose) onClose()
      else setValue('')
    } catch {
      setError(true)
    }
  }
  return <form className="community-comment-form" onSubmit={(event) => void submit(event)}>
    <input ref={input} aria-label={label} placeholder={label} value={value} maxLength={300} disabled={busy}
      onChange={(event) => {
        setValue(event.target.value)
        if (!event.target.value && !(event.nativeEvent as InputEvent).isComposing) onClose?.()
      }} onCompositionEnd={(event) => { if (!event.currentTarget.value) onClose?.() }}
      onKeyDown={(event) => { if (event.key === 'Escape' && !event.nativeEvent.isComposing) onClose?.() }} />
    <Button variant="outline" className="community-icon" type="submit" disabled={busy || !value.trim()} aria-label="ส่ง">
      <Send size={17} aria-hidden="true" />
    </Button>
    {error && <p role="alert">บันทึกความคิดเห็นไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
  </form>
}
