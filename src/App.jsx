import { useEffect, useMemo, useState } from 'react'
import { login, logout, observeAuth, register } from './services/authService.js'
import { changeDonationStatus, createDonation as persistDonation, deleteDonation, listDonations, updateDonation } from './services/donationService.js'
import { createInterest, decideInterest, markOwnerInterestsSeen, observeInterests } from './services/interestService.js'
import { markMessagesSeen, observeUserMessages, sendMessage as persistMessage } from './services/chatService.js'
import { prepareDonationImage } from './services/imageService.js'
import { persistenceMode } from './services/firebase.js'

const categories = ['Todos', 'Alimentos', 'Roupas', 'Móveis', 'Livros', 'Brinquedos', 'Eletrônicos']
const statusLabelsByType = {
  donation: { available: 'Disponível', reserved: 'Reservado', donated: 'Doado' },
  request: { available: 'Em aberto', reserved: 'Combinando', donated: 'Atendido' },
}
const interestLabels = { pending: 'Aguardando', accepted: 'Aceito', rejected: 'Recusado' }
const iconByCategory = { Alimentos: '🧺', Roupas: '👕', Móveis: '🪑', Livros: '📚', Brinquedos: '🧸', Eletrônicos: '🔌' }

const initialDonations = [
  { id: 1, type: 'donation', title: 'Cadeira para escritório', category: 'Móveis', neighborhood: 'Vila Assunção', description: 'Cadeira em bom estado, com pequenos sinais de uso.', icon: '🪑', posted: 'Hoje', status: 'available' },
  { id: 2, type: 'donation', title: 'Coleção de livros infantis', category: 'Livros', neighborhood: 'Centro', description: 'Seis livros ilustrados indicados para crianças de 6 a 9 anos.', icon: '📚', posted: 'Ontem', status: 'available' },
  { id: 3, type: 'donation', title: 'Casaco de inverno', category: 'Roupas', neighborhood: 'Jardim Bela Vista', description: 'Casaco tamanho M, higienizado e pronto para uso.', icon: '🧥', posted: 'Há 2 dias', status: 'available' },
  { id: 4, type: 'request', title: 'Cesta básica para família', category: 'Alimentos', neighborhood: 'Centro', description: 'Preciso de alimentos não perecíveis (arroz, feijão, óleo ou macarrão) para esta semana.', icon: '🧺', posted: 'Hoje', status: 'available' },
  { id: 5, type: 'request', title: 'Roupas infantis tamanho 4 a 6', category: 'Roupas', neighborhood: 'Vila Assunção', description: 'Procuro agasalhos e camisetas infantis em bom estado para duas crianças.', icon: '👕', posted: 'Ontem', status: 'available' },
]

function getPublicationType(item) {
  return item?.type === 'request' ? 'request' : 'donation'
}

function getStatusLabel(item, statusOverride) {
  const type = getPublicationType(item)
  const status = statusOverride || item?.status || 'available'
  return statusLabelsByType[type][status] || statusLabelsByType[type].available
}

function Header({ currentUser, notificationCount, activeTab, onSelectTab, onAuth, onDashboard, onDonate, onLogout }) {
  return (
    <header className="header">
      <a className="brand" href="#inicio">
        <span className="brand-mark">AV</span>
        <span>AjudaVizinho</span>
      </a>
      <nav className="nav">
        <a
          href="#doacoes"
          className={activeTab === 'donation' ? 'nav-active' : ''}
          onClick={() => onSelectTab('donation')}
        >
          Doações
        </a>
        <a
          href="#doacoes"
          className={activeTab === 'request' ? 'nav-active' : ''}
          onClick={() => onSelectTab('request')}
        >
          Pedidos de ajuda
        </a>
        <a href="#como-funciona">Como funciona</a>
        {currentUser ? (
          <div className="user-menu">
            <button className="link-button account-button" onClick={onDashboard}>
              Minha conta
              {notificationCount > 0 && (
                <span className="notification-badge" aria-label={`${notificationCount} solicitações novas`}>
                  {notificationCount}
                </span>
              )}
            </button>
            <button className="link-button" onClick={onLogout}>Sair</button>
          </div>
        ) : (
          <button className="link-button" onClick={onAuth}>Entrar</button>
        )}
        <button className="button button-small" onClick={onDonate}>Doar item</button>
      </nav>
    </header>
  )
}

function DonationCard({ donation, onSelect }) {
  const isRequest = getPublicationType(donation) === 'request'
  const icon = donation.icon || iconByCategory[donation.category] || '📦'
  const statusClass = isRequest && donation.status === 'available'
    ? 'status status-request'
    : `status status-${donation.status}`

  return (
    <article className={`donation-card ${isRequest ? 'is-request' : ''}`}>
      <div className={`card-visual visual-${String(donation.id).length % 4}`}>
        {donation.imageData ? <img src={donation.imageData} alt={`Foto de ${donation.title}`} /> : <span>{icon}</span>}
        <span className={statusClass}>{getStatusLabel(donation)}</span>
      </div>
      <div className="card-content">
        <p className="eyebrow">{isRequest ? 'Pedido de ajuda' : 'Doação'} · {donation.category}</p>
        <h3>{donation.title}</h3>
        <p className="location">● {donation.neighborhood} · {donation.posted}</p>
        <p>{donation.description}</p>
        <button className="text-button" onClick={() => onSelect(donation)}>
          {isRequest ? 'Ver pedido →' : 'Ver detalhes →'}
        </button>
      </div>
    </article>
  )
}

function DonationModal({ donation, currentUser, onClose, onEdit, onDelete, onInterest, onStatus }) {
  if (!donation) return null
  const isOwner = currentUser?.id === donation.ownerId
  const type = getPublicationType(donation)
  const isRequest = type === 'request'
  const icon = donation.icon || iconByCategory[donation.category] || '📦'
  const statusEntries = Object.entries(statusLabelsByType[type])

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="close-button" onClick={onClose}>×</button>
        {donation.imageData ? (
          <img className="modal-image" src={donation.imageData} alt={`Foto de ${donation.title}`} />
        ) : (
          <div className="modal-icon">{icon}</div>
        )}
        <p className="eyebrow">{isRequest ? 'Pedido de ajuda' : 'Doação'} · {donation.category} · {getStatusLabel(donation)}</p>
        <h2>{donation.title}</h2>
        <p className="location">● {donation.neighborhood} · {donation.posted}</p>
        <p>{donation.description}</p>
        {isOwner ? (
          <div className="owner-actions">
            <button className="button button-full" onClick={() => onEdit(donation)}>Editar publicação</button>
            <label>
              Status
              <select value={donation.status} onChange={(event) => onStatus(donation, event.target.value)}>
                {statusEntries.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <button className="danger-button" onClick={() => onDelete(donation)}>Excluir publicação</button>
          </div>
        ) : (
          <button className="button button-full" disabled={donation.status !== 'available'} onClick={() => onInterest(donation)}>
            {donation.status === 'available'
              ? (isRequest ? 'Posso ajudar' : 'Tenho interesse')
              : (isRequest ? 'Pedido indisponível' : 'Item indisponível')}
          </button>
        )}
        <small>
          {isRequest
            ? 'O contato será combinado somente após quem fez o pedido aceitar sua oferta de ajuda.'
            : 'O contato será combinado somente após a aprovação do doador.'}
        </small>
      </section>
    </div>
  )
}

function DonationFormModal({ donation, defaultType = 'donation', onClose, onSave }) {
  const initialType = donation ? getPublicationType(donation) : (defaultType === 'request' ? 'request' : 'donation')
  const [form, setForm] = useState(
    donation
      ? {
          type: initialType,
          title: donation.title,
          category: donation.category,
          neighborhood: donation.neighborhood,
          description: donation.description,
          imageData: donation.imageData || '',
        }
      : {
          type: initialType,
          title: '',
          category: initialType === 'request' ? 'Alimentos' : 'Roupas',
          neighborhood: '',
          description: '',
          imageData: '',
        },
  )
  const [loading, setLoading] = useState(false)
  const [processingImage, setProcessingImage] = useState(false)
  const [imageError, setImageError] = useState('')
  const isRequest = form.type === 'request'

  function switchType(nextType) {
    setForm((current) => ({
      ...current,
      type: nextType,
      category: !donation && nextType === 'request' && current.category === 'Roupas' && !current.title
        ? 'Alimentos'
        : current.category,
    }))
  }

  async function selectImage(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setImageError('')
    setProcessingImage(true)
    try {
      const imageData = await prepareDonationImage(file)
      setForm((current) => ({ ...current, imageData }))
    } catch (error) {
      setImageError(error.message)
      event.target.value = ''
    } finally {
      setProcessingImage(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    await onSave(form, donation)
    setLoading(false)
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal modal-form" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="close-button" onClick={onClose}>×</button>
        <p className="eyebrow">
          {donation
            ? (isRequest ? 'Editar pedido de ajuda' : 'Editar doação')
            : (isRequest ? 'Novo pedido de ajuda' : 'Nova doação')}
        </p>
        <h2>
          {donation
            ? (isRequest ? 'Atualize os dados do pedido.' : 'Atualize os dados da doação.')
            : (isRequest ? 'Conte para a vizinhança o que você precisa.' : 'Doe algo que já cumpriu seu papel na sua casa.')}
        </h2>
        {!donation && (
          <div className="auth-tabs">
            <button type="button" className={!isRequest ? 'active' : ''} onClick={() => switchType('donation')}>
              Quero doar
            </button>
            <button type="button" className={isRequest ? 'active' : ''} onClick={() => switchType('request')}>
              Preciso de ajuda
            </button>
          </div>
        )}
        <form onSubmit={submit}>
          <label>
            {isRequest ? 'Do que você precisa?' : 'Nome do item'}
            <input
              required
              maxLength="60"
              placeholder={isRequest ? 'Ex.: Cesta básica, roupas infantis, berço...' : 'Ex.: Cadeira, casaco, livros...'}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <div className="form-row">
            <label>
              Categoria
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categories.slice(1).map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Bairro
              <input required maxLength="40" value={form.neighborhood} onChange={(e) => setForm({ ...form, neighborhood: e.target.value })} />
            </label>
          </div>
          <label>
            Descrição
            <textarea
              required
              maxLength="240"
              rows="4"
              placeholder={isRequest ? 'Informe tamanhos, quantidades ou detalhes que ajudem quem puder doar.' : 'Descreva o estado do item e detalhes para retirada.'}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>
          <label>
            {isRequest ? 'Foto de referência' : 'Foto do item'} <span className="optional-label">(opcional)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} />
          </label>
          <small className="field-help">JPG, PNG ou WebP, com até 8 MB. A imagem será reduzida antes do envio.</small>
          {processingImage && <p className="image-progress">Preparando foto…</p>}
          {imageError && <p className="form-error">{imageError}</p>}
          {form.imageData && (
            <div className="image-preview">
              <img src={form.imageData} alt="Pré-visualização da foto" />
              <button type="button" className="remove-image-button" onClick={() => setForm({ ...form, imageData: '' })}>Remover foto</button>
            </div>
          )}
          <button className="button button-full" disabled={loading || processingImage}>
            {loading
              ? 'Salvando…'
              : processingImage
                ? 'Preparando foto…'
                : donation
                  ? 'Salvar alterações'
                  : (isRequest ? 'Publicar pedido' : 'Publicar doação')}
          </button>
        </form>
      </section>
    </div>
  )
}

function AuthModal({ onAuthenticated, onClose }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '', neighborhood: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      onAuthenticated(mode === 'register' ? await register(form) : await login(form))
    } catch (caught) {
      setError(caught.message || 'Não foi possível concluir a autenticação.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal modal-form" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <button className="close-button" onClick={onClose}>×</button>
        <p className="eyebrow">Sua conta</p>
        <h2>{mode === 'login' ? 'Entre para continuar' : 'Faça parte da comunidade'}</h2>
        <div className="auth-tabs">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Entrar</button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Criar conta</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'register' && (
            <>
              <label>Nome<input required maxLength="80" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label>Bairro<input required maxLength="40" value={form.neighborhood} onChange={(e) => setForm({ ...form, neighborhood: e.target.value })} /></label>
            </>
          )}
          <label>E-mail<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Senha<input required type="password" minLength="6" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          {error && <p className="form-error">{error}</p>}
          <button className="button button-full" disabled={loading}>{loading ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'}</button>
        </form>
      </section>
    </div>
  )
}

function formatMessageTime(value) {
  const date = value?.toDate ? value.toDate() : new Date(value || Date.now())
  if (Number.isNaN(date.getTime())) return 'Agora'
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function ChatModal({ currentUser, donation, interest, messages, onClose, onRead, onSend }) {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const closed = donation?.status !== 'reserved'
  const isRequest = getPublicationType(donation) === 'request'

  useEffect(() => { onRead(messages) }, [messages, onRead])

  async function submit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await onSend(text)
      setText('')
    } catch (caught) {
      setError(caught.message || 'Não foi possível enviar a mensagem.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal chat-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="close-button" onClick={onClose}>×</button>
        <p className="eyebrow">{isRequest ? 'Combinar entrega' : 'Combinar retirada'}</p>
        <h2>{interest.donationTitle}</h2>
        <p className="chat-help">
          {isRequest
            ? 'Conversa privada entre quem fez o pedido e quem se ofereceu para ajudar.'
            : 'Conversa privada entre o doador e a pessoa com interesse aceito.'}
        </p>
        <div className="chat-messages" aria-live="polite">
          {messages.length ? messages.map((message) => (
            <article key={message.id} className={`chat-message ${message.senderId === currentUser.id ? 'own' : ''}`}>
              <strong>{message.senderId === currentUser.id ? 'Você' : message.senderName}</strong>
              <p>{message.text}</p>
              <time>{formatMessageTime(message.createdAt)}</time>
            </article>
          )) : <p className="muted">Nenhuma mensagem ainda. Combine aqui o dia, horário e local.</p>}
        </div>
        {closed ? (
          <p className="chat-closed">Conversa encerrada porque esta publicação não está mais em andamento.</p>
        ) : (
          <form className="chat-form" onSubmit={submit}>
            <label>
              <span className="sr-only">Mensagem</span>
              <textarea required maxLength="500" rows="3" placeholder="Escreva uma mensagem…" value={text} onChange={(event) => setText(event.target.value)} />
            </label>
            <div>
              <small>{text.length}/500</small>
              <button className="button" disabled={loading}>{loading ? 'Enviando…' : 'Enviar'}</button>
            </div>
            {error && <p className="form-error">{error}</p>}
          </form>
        )}
      </section>
    </div>
  )
}

function DashboardModal({ currentUser, donations, interests, messages, onClose, onOpenDonation, onDecision, onOpenChat }) {
  const myDonations = donations.filter((item) => item.ownerId === currentUser.id && getPublicationType(item) === 'donation')
  const myRequests = donations.filter((item) => item.ownerId === currentUser.id && getPublicationType(item) === 'request')
  const received = interests.filter((item) => item.ownerId === currentUser.id)
  const sent = interests.filter((item) => item.interestedUserId === currentUser.id)
  const findPublication = (donationId) => donations.find((item) => item.id === donationId)
  const unreadFor = (interest) => messages.filter((message) => message.interestId === interest.id && message.senderId !== currentUser.id && message.seenByRecipient !== true).length
  const chatButton = (item) => item.status === 'accepted' && (
    <button className="chat-button" onClick={() => onOpenChat(item)}>
      Abrir chat{unreadFor(item) > 0 && <span>{unreadFor(item)} nova{unreadFor(item) > 1 ? 's' : ''}</span>}
    </button>
  )

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal dashboard" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="close-button" onClick={onClose}>×</button>
        <p className="eyebrow">Painel do usuário</p>
        <h2>Olá, {currentUser.name.split(' ')[0]}</h2>

        <h3>Minhas doações</h3>
        {myDonations.length ? (
          <div className="dashboard-list">
            {myDonations.map((item) => (
              <button key={item.id} onClick={() => onOpenDonation(item)}>
                <span>{item.icon || iconByCategory[item.category] || '📦'} {item.title}</span>
                <strong>{getStatusLabel(item)}</strong>
              </button>
            ))}
          </div>
        ) : <p className="muted">Você ainda não publicou uma doação.</p>}

        <h3>Meus pedidos de ajuda</h3>
        {myRequests.length ? (
          <div className="dashboard-list">
            {myRequests.map((item) => (
              <button key={item.id} onClick={() => onOpenDonation(item)}>
                <span>{item.icon || iconByCategory[item.category] || '📦'} {item.title}</span>
                <strong>{getStatusLabel(item)}</strong>
              </button>
            ))}
          </div>
        ) : <p className="muted">Você ainda não publicou um pedido de ajuda.</p>}

        <h3>Solicitações recebidas</h3>
        {received.length ? (
          <div className="request-list">
            {received.map((item) => {
              const isRequest = getPublicationType(findPublication(item.donationId)) === 'request'
              return (
                <article key={item.id} className={item.ownerSeen === false ? 'request-unread' : ''}>
                  <div className="request-summary">
                    <div>
                      <strong>{item.interestedUserName}</strong>
                      <span>{isRequest ? ' pode ajudar com ' : ' quer receber '}“{item.donationTitle}”</span>
                      {item.ownerSeen === false && <span className="new-request-label">Nova</span>}
                    </div>
                    <span className={`request-status status-${item.status}`}>{interestLabels[item.status]}</span>
                  </div>
                  {item.status === 'pending' && (
                    <div>
                      <button className="accept-button" onClick={() => onDecision(item, 'accepted')}>Aceitar</button>
                      <button className="reject-button" onClick={() => onDecision(item, 'rejected')}>Recusar</button>
                    </div>
                  )}
                  {chatButton(item)}
                </article>
              )
            })}
          </div>
        ) : <p className="muted">Nenhuma solicitação recebida.</p>}

        <h3>Meus interesses e ofertas de ajuda</h3>
        {sent.length ? (
          <div className="request-list">
            {sent.map((item) => {
              const isRequest = getPublicationType(findPublication(item.donationId)) === 'request'
              return (
                <article key={item.id}>
                  <div className="request-summary">
                    <span>{isRequest ? 'Ajuda em: ' : 'Interesse em: '}{item.donationTitle}</span>
                    <span className={`request-status status-${item.status}`}>{interestLabels[item.status]}</span>
                  </div>
                  {chatButton(item)}
                </article>
              )
            })}
          </div>
        ) : <p className="muted">Você ainda não demonstrou interesse nem ofereceu ajuda.</p>}
      </section>
    </div>
  )
}

export default function App() {
  const [donations, setDonations] = useState(initialDonations)
  const [interests, setInterests] = useState([])
  const [messages, setMessages] = useState([])
  const [currentUser, setCurrentUser] = useState(null)
  const [activeTab, setActiveTab] = useState('donation')
  const [queryText, setQueryText] = useState('')
  const [category, setCategory] = useState('Todos')
  const [selected, setSelected] = useState(null)
  const [formDonation, setFormDonation] = useState()
  const [formType, setFormType] = useState('donation')
  const [chatInterest, setChatInterest] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')

  useEffect(() => observeAuth(setCurrentUser), [])
  useEffect(() => {
    let active = true
    listDonations(initialDonations)
      .then((items) => active && setDonations(items))
      .catch(() => active && setNotice('Não foi possível carregar as publicações.'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!currentUser) { setInterests([]); return undefined }
    return observeInterests(currentUser, setInterests, () => setNotice('Não foi possível carregar as solicitações.'))
  }, [currentUser])
  useEffect(() => {
    if (!currentUser) { setMessages([]); return undefined }
    return observeUserMessages(currentUser, setMessages, () => setNotice('Não foi possível carregar as mensagens.'))
  }, [currentUser])

  const donationCount = useMemo(() => donations.filter((item) => getPublicationType(item) === 'donation').length, [donations])
  const requestCount = useMemo(() => donations.filter((item) => getPublicationType(item) === 'request').length, [donations])

  const filtered = useMemo(
    () => donations.filter(
      (item) => getPublicationType(item) === activeTab
        && (category === 'Todos' || item.category === category)
        && `${item.title} ${item.description} ${item.neighborhood}`.toLocaleLowerCase('pt-BR').includes(queryText.trim().toLocaleLowerCase('pt-BR')),
    ),
    [donations, activeTab, category, queryText],
  )

  const interestNotificationCount = useMemo(() => interests.filter((item) => item.ownerId === currentUser?.id && item.ownerSeen !== true).length, [interests, currentUser])
  const messageNotificationCount = useMemo(() => messages.filter((message) => message.senderId !== currentUser?.id && message.seenByRecipient !== true).length, [messages, currentUser])
  const notificationCount = interestNotificationCount + messageNotificationCount

  useEffect(() => {
    if (notificationCount > 0) setNotice(`Você tem ${notificationCount} nova${notificationCount > 1 ? 's' : ''} notificação${notificationCount > 1 ? 'ões' : ''}.`)
  }, [notificationCount])

  function requireAuth(action) {
    if (!currentUser) {
      setNotice('Entre ou crie uma conta para continuar.')
      setAuthOpen(true)
      return false
    }
    action()
    return true
  }

  function openCreateForm(type) {
    requireAuth(() => {
      setFormDonation(undefined)
      setFormType(type)
      setFormOpen(true)
    })
  }

  async function saveDonation(form, existing) {
    try {
      const data = { ...form, icon: iconByCategory[form.category] || '📦' }
      const saved = existing ? await updateDonation(existing, data, currentUser) : await persistDonation(data, currentUser)
      setDonations((items) => existing ? items.map((item) => item.id === saved.id ? saved : item) : [saved, ...items])
      setSelected(existing ? saved : null)
      setFormOpen(false)
      if (!existing) setActiveTab(getPublicationType(saved))
      const isRequest = getPublicationType(saved) === 'request'
      setNotice(
        existing
          ? (isRequest ? 'Pedido de ajuda atualizado.' : 'Doação atualizada.')
          : (isRequest ? 'Pedido de ajuda publicado com sucesso.' : 'Doação publicada com sucesso.'),
      )
    } catch (error) {
      setNotice(error.message)
    }
  }

  async function interest(donation) {
    if (!requireAuth(() => {})) return
    try {
      const created = await createInterest(donation, currentUser)
      setInterests((items) => [created, ...items])
      setSelected(null)
      setNotice(getPublicationType(donation) === 'request' ? 'Oferta de ajuda enviada para quem fez o pedido.' : 'Interesse enviado ao doador.')
    } catch (error) {
      setNotice(error.message)
    }
  }

  async function status(donation, value) {
    try {
      const updated = await changeDonationStatus(donation, value, currentUser)
      setDonations((items) => items.map((item) => item.id === updated.id ? updated : item))
      setSelected(updated)
      setNotice(`Publicação marcada como ${getStatusLabel(updated, value).toLowerCase()}.`)
    } catch (error) {
      setNotice(error.message)
    }
  }

  async function remove(donation) {
    if (!window.confirm('Excluir esta publicação definitivamente?')) return
    try {
      await deleteDonation(donation, currentUser)
      setDonations((items) => items.filter((item) => item.id !== donation.id))
      setSelected(null)
      setNotice('Publicação excluída.')
    } catch (error) {
      setNotice(error.message)
    }
  }

  async function decision(item, value) {
    try {
      const updated = await decideInterest(item, value, currentUser)
      setInterests((items) => items.map((current) => current.id === updated.id ? updated : current))
      if (value === 'accepted') {
        setDonations((items) => items.map((donation) => donation.id === item.donationId ? { ...donation, status: 'reserved' } : donation))
      }
      const publication = donations.find((donation) => donation.id === item.donationId)
      const isRequest = getPublicationType(publication) === 'request'
      setNotice(
        value === 'accepted'
          ? (isRequest ? 'Oferta de ajuda aceita! Combine a entrega pelo chat.' : 'Solicitação aceita e item reservado.')
          : 'Solicitação recusada.',
      )
    } catch (error) {
      setNotice(error.message)
    }
  }

  async function openDashboard() {
    setDashboardOpen(true)
    try {
      setInterests(await markOwnerInterestsSeen(interests, currentUser))
    } catch {
      setNotice('Não foi possível marcar as notificações como visualizadas.')
    }
  }

  async function openChat(item) {
    setDashboardOpen(false)
    setChatInterest(item)
    const conversation = messages.filter((message) => message.interestId === item.id)
    try {
      const viewed = await markMessagesSeen(conversation, currentUser)
      const viewedById = new Map(viewed.map((message) => [message.id, message]))
      setMessages((items) => items.map((message) => viewedById.get(message.id) || message))
    } catch {
      setNotice('Não foi possível marcar as mensagens como lidas.')
    }
  }

  async function readChat(conversation) {
    const unread = conversation.some((message) => message.senderId !== currentUser?.id && message.seenByRecipient !== true)
    if (!unread) return
    try {
      const viewed = await markMessagesSeen(conversation, currentUser)
      const viewedById = new Map(viewed.map((message) => [message.id, message]))
      setMessages((items) => items.map((message) => viewedById.get(message.id) || message))
    } catch {
      setNotice('Não foi possível marcar as mensagens como lidas.')
    }
  }

  async function sendChatMessage(text) {
    const donation = donations.find((item) => item.id === chatInterest.donationId)
    const saved = await persistMessage(chatInterest, currentUser, text, donation?.status)
    setMessages((items) => items.some((message) => message.id === saved.id) ? items : [...items, saved])
  }

  async function signOut() {
    await logout()
    setDashboardOpen(false)
    setChatInterest(null)
    setNotice('Sessão encerrada.')
  }

  const isRequestTab = activeTab === 'request'

  return (
    <>
      <Header
        currentUser={currentUser}
        notificationCount={notificationCount}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onAuth={() => setAuthOpen(true)}
        onDashboard={openDashboard}
        onDonate={() => openCreateForm('donation')}
        onLogout={signOut}
      />
      <main>
        <div className={`mode-banner ${persistenceMode === 'firebase' ? 'connected' : ''}`}>
          <strong>{persistenceMode === 'firebase' ? 'Firebase conectado' : 'Modo demonstração local'}</strong>
          <span>{persistenceMode === 'firebase' ? 'Contas, doações, pedidos e interesses são persistidos na nuvem.' : 'Os dados ficam somente neste navegador.'}</span>
        </div>

        <section className="hero" id="inicio">
          <div className="hero-copy">
            <p className="eyebrow">Solidariedade começa perto</p>
            <h1>O que não serve mais para você pode transformar o dia de alguém.</h1>
            <p>Doe itens em bom estado, peça ajuda quando precisar e fortaleça sua comunidade.</p>
            <div className="hero-actions">
              <a className="button" href="#doacoes" onClick={() => setActiveTab('donation')}>Encontrar doações</a>
              <button className="button button-secondary" onClick={() => openCreateForm('donation')}>Quero doar</button>
              <button className="button button-secondary" onClick={() => openCreateForm('request')}>Preciso de ajuda</button>
            </div>
            <div className="trust-row">
              <span>✓ Gratuito</span>
              <span>✓ Local</span>
              <span>✓ Sem venda</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="sun"></div>
            <div className="box"><span>♥</span></div>
            <span className="floating-item item-one">📘</span>
            <span className="floating-item item-two">🧸</span>
            <span className="floating-item item-three">👕</span>
          </div>
        </section>

        <section className="search-panel">
          <label className="search-field">
            <span>⌕</span>
            <span className="sr-only">Pesquisar</span>
            <input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={isRequestTab ? 'Buscar pedidos por item ou bairro...' : 'O que você está procurando?'}
            />
          </label>
          <label className="category-field">
            <span className="sr-only">Categoria</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((item) => (
                <option key={item} value={item}>{item === 'Todos' ? 'Todas as categorias' : item}</option>
              ))}
            </select>
          </label>
        </section>

        {notice && <div className="notice">{notice}<button onClick={() => setNotice('')}>×</button></div>}

        <section className="donations-section" id="doacoes">
          <div className="feed-tabs" role="tablist" aria-label="Tipo de publicação">
            <button
              type="button"
              role="tab"
              aria-selected={!isRequestTab}
              className={`feed-tab ${!isRequestTab ? 'active' : ''}`}
              onClick={() => setActiveTab('donation')}
            >
              <div>
                <strong>Doações disponíveis</strong>
                <span>Itens oferecidos por doadores</span>
              </div>
              <span className="feed-tab-count">{donationCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRequestTab}
              className={`feed-tab ${isRequestTab ? 'active' : ''}`}
              onClick={() => setActiveTab('request')}
            >
              <div>
                <strong>Pedidos de ajuda</strong>
                <span>Pessoas que precisam de doação</span>
              </div>
              <span className="feed-tab-count">{requestCount}</span>
            </button>
          </div>

          <div className="section-heading">
            <div>
              <p className="eyebrow">{isRequestTab ? 'Quem precisa perto de você' : 'Perto de você'}</p>
              <h2>{isRequestTab ? 'Pedidos de ajuda' : 'Doações'}</h2>
            </div>
            <div className="section-heading-actions">
              <p>{filtered.length} {filtered.length === 1 ? (isRequestTab ? 'pedido encontrado' : 'item encontrado') : (isRequestTab ? 'pedidos encontrados' : 'itens encontrados')}</p>
              <button className="button button-small" onClick={() => openCreateForm(activeTab)}>
                {isRequestTab ? '+ Pedir ajuda' : '+ Doar item'}
              </button>
            </div>
          </div>

          {loading ? (
            <div className="empty-state"><h3>Carregando publicações</h3></div>
          ) : filtered.length ? (
            <div className="donation-grid">
              {filtered.map((item) => <DonationCard key={item.id} donation={item} onSelect={setSelected} />)}
            </div>
          ) : (
            <div className="empty-state">
              <h3>{isRequestTab ? 'Nenhum pedido de ajuda encontrado' : 'Nenhuma doação encontrada'}</h3>
              <p className="muted">
                {isRequestTab
                  ? 'Precisa de cesta básica, roupas ou móveis? Publique seu pedido para a vizinhança.'
                  : 'Tente outro filtro ou publique o primeiro item desta categoria.'}
              </p>
              <button className="button button-small" onClick={() => openCreateForm(activeTab)}>
                {isRequestTab ? 'Publicar pedido de ajuda' : 'Publicar doação'}
              </button>
            </div>
          )}
        </section>

        <section className="how-section" id="como-funciona">
          <div>
            <p className="eyebrow">Simples do início ao fim</p>
            <h2>Como funciona</h2>
          </div>
          <ol className="steps">
            <li><span>01</span><h3>Publique</h3><p>Cadastre um item para doação ou publique o que você está precisando.</p></li>
            <li><span>02</span><h3>Conecte</h3><p>Um vizinho demonstra interesse ou se oferece para ajudar.</p></li>
            <li><span>03</span><h3>Combine</h3><p>Aprove a solicitação e combine a entrega pelo chat privado.</p></li>
          </ol>
        </section>
      </main>
      <footer>
        <strong>AjudaVizinho</strong>
        <span>Projeto acadêmico · Ciência da Computação</span>
      </footer>

      <DonationModal
        donation={selected}
        currentUser={currentUser}
        onClose={() => setSelected(null)}
        onEdit={(item) => {
          setSelected(null)
          setFormDonation(item)
          setFormType(getPublicationType(item))
          setFormOpen(true)
        }}
        onDelete={remove}
        onInterest={interest}
        onStatus={status}
      />
      {formOpen && (
        <DonationFormModal
          donation={formDonation}
          defaultType={formType}
          onClose={() => setFormOpen(false)}
          onSave={saveDonation}
        />
      )}
      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onAuthenticated={(user) => {
            setCurrentUser(user)
            setAuthOpen(false)
            setNotice(`Bem-vindo, ${user.name.split(' ')[0]}!`)
          }}
        />
      )}
      {dashboardOpen && currentUser && (
        <DashboardModal
          currentUser={currentUser}
          donations={donations}
          interests={interests}
          messages={messages}
          onClose={() => setDashboardOpen(false)}
          onOpenDonation={(item) => { setDashboardOpen(false); setSelected(item) }}
          onDecision={decision}
          onOpenChat={openChat}
        />
      )}
      {chatInterest && currentUser && (
        <ChatModal
          currentUser={currentUser}
          donation={donations.find((item) => item.id === chatInterest.donationId)}
          interest={chatInterest}
          messages={messages.filter((message) => message.interestId === chatInterest.id)}
          onClose={() => setChatInterest(null)}
          onRead={readChat}
          onSend={sendChatMessage}
        />
      )}
    </>
  )
}
