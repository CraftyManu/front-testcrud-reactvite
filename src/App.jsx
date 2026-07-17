import { Fragment, useMemo, useState } from 'react'

const initialUser = {
  nombre: 'Ada', apellido: 'Lovelace', email: 'ada@example.com', password: '123456',
  fechaNacimiento: '1995-12-10', genero: 'Femenino', telefono: '+54 11 5555-5555',
  direccion: 'Calle Principal 123', localidad: 'Buenos Aires', provincia: 'Buenos Aires',
  pais: 'Argentina', codigoPostal: '1000', role: 'USER', userName: 'ada.lovelace'
}

const pretty = (value) => JSON.stringify(value, null, 2)
const toJson = (text) => { try { return JSON.parse(text) } catch { throw new Error('El body debe contener JSON válido.') } }
const methodClass = (method) => `method ${method.toLowerCase()}`

function JsonCode({ value, empty = 'Aún no hay contenido.' }) {
  const text = value === undefined || value === null || value === '' ? empty : typeof value === 'string' ? value : pretty(value)
  const tokens = text.split(/("(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*")|(\b(?:true|false|null)\b)|(\b-?\d+(?:\.\d+)?\b)/g)
  return <>{tokens.map((part, index) => {
    if (!part) return null
    const type = /"\s*:$/.test(part) ? 'json-key' : /^"/.test(part) ? 'json-string' : /^(true|false|null)$/.test(part) ? 'json-literal' : /^-?\d/.test(part) ? 'json-number' : ''
    return <span className={type} key={index}>{part}</span>
  })}</>
}

function CopyButton({ value, label = 'Copiar' }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => { if (!value) return; await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1600) }
  return <button className="copy" onClick={copy} disabled={!value}>{copied ? '✓ Copiado' : `⧉ ${label}`}</button>
}

function Code({ children, empty = 'Aún no hay respuesta.' }) {
  return <pre className="code"><code><JsonCode value={children} empty={empty} /></code></pre>
}

function Result({ result, token, onClear }) {
  if (!result) return <div className="result empty-result">Ejecutá la prueba para ver el detalle completo de la respuesta.</div>
  return <div className="result">
    <div className="metrics"><span className={result.ok ? 'status success' : 'status error'}>HTTP {result.status} {result.statusText}</span><span>◷ {result.time} ms</span><button className="clear-response" onClick={onClear}>Limpiar respuesta</button></div>
    {token && <div className="token-result"><span>JWT obtenido</span><code>{token}</code><CopyButton value={token} label="Copiar token" /></div>}
    <label>Response completa (JSON)</label><Code>{result.data}</Code>
  </div>
}

function RequestPreview({ method, url, headers, body }) {
  return <div className="request-preview">
    <div className="preview-title"><span className={methodClass(method)}>{method}</span><code>{url}</code></div>
    <div className="preview-grid"><div><label>Headers</label><Code>{headers}</Code></div>{body !== undefined && <div><label>Body</label><Code>{body || {}}</Code></div>}</div>
  </div>
}

function App() {
  const [baseUrl, setBaseUrl] = useState('http://localhost:7000')
  const [token, setToken] = useState('')
  const [login, setLogin] = useState({ email: 'usuario@ejemplo.com', password: 'password' })
  const [loginBody, setLoginBody] = useState(pretty({ email: 'usuario@ejemplo.com', password: 'password' }))
  const [showPassword, setShowPassword] = useState(false)
  const [userId, setUserId] = useState('')
  const [email, setEmail] = useState('')
  const [createBody, setCreateBody] = useState(pretty(initialUser))
  const [updateBody, setUpdateBody] = useState(pretty({ nombre: 'Ada', telefono: '+54 11 5555-0000' }))
  const [results, setResults] = useState({})
  const [history, setHistory] = useState([])
  const [toast, setToast] = useState(null)
  const auth = useMemo(() => token ? { Authorization: `Bearer ${token}` } : {}, [token])
  const notify = (message, type = 'success') => { setToast({ message, type }); setTimeout(() => setToast(null), 3500) }
  const url = (path) => `${baseUrl.replace(/\/$/, '')}${path}`
  const updateLoginField = (field, value) => {
    const next = { ...login, [field]: value }
    setLogin(next)
    setLoginBody(pretty(next))
  }
  const clearResult = (key) => setResults(prev => {
    const next = { ...prev }
    delete next[key]
    return next
  })
  const clearAllResults = () => {
    setResults({})
    notify('Se limpiaron todas las respuestas.')
  }
  const logout = () => {
    setToken('')
    clearResult('login')
    notify('Sesión cerrada. El token JWT fue eliminado.')
  }

  const run = async (key, method, path, body, isLogin = false) => {
    const target = url(path), headers = { 'Content-Type': 'application/json', ...(isLogin ? {} : auth) }
    const sentBody = body === undefined ? undefined : typeof body === 'string' ? toJson(body) : body
    const started = performance.now()
    let output
    try {
      const res = await fetch(target, { method, headers, body: sentBody === undefined ? undefined : JSON.stringify(sentBody) })
      const text = await res.text(); let data
      try { data = text ? JSON.parse(text) : { message: 'Sin contenido' } } catch { data = { raw: text } }
      output = { status: res.status, statusText: res.statusText, ok: res.ok, time: Math.round(performance.now() - started), data }
      if (isLogin && res.ok) {
        const receivedToken = data?.data?.token || data?.token || data?.accessToken
        if (receivedToken) { setToken(receivedToken); output.token = receivedToken; notify('Login exitoso. Token JWT cargado.') }
        else notify('Login correcto, pero no se encontró un token en la respuesta.', 'error')
      } else notify(res.ok ? 'Request ejecutada correctamente.' : `La API respondió con HTTP ${res.status}.`, res.ok ? 'success' : 'error')
    } catch (error) {
      output = { status: '—', statusText: 'Error de conexión', ok: false, time: Math.round(performance.now() - started), data: { error: error.message, hint: 'Verificá que el backend esté activo en el puerto 7000 y que CORS permita este origen.' } }
      notify('No fue posible conectar con el backend.', 'error')
    }
    setResults(prev => ({ ...prev, [key]: output }))
    setHistory(prev => [{ id: crypto.randomUUID(), method, target, status: output.status, time: output.time, ok: output.ok, at: new Date().toLocaleTimeString('es-AR') }, ...prev].slice(0, 30))
  }
  const protectedHeaders = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  const tests = [
    { key: 'all', title: '2) GET · Todos los usuarios', method: 'GET', path: '/users', description: 'Obtiene la lista completa de usuarios.', action: () => run('all', 'GET', '/users') },
    { key: 'id', title: '3) GET · Usuario por ID', method: 'GET', path: userId ? `/users/${userId}` : '/users/:id', description: 'Busca un usuario mediante su identificador MongoDB.', input: { value: userId, set: setUserId, placeholder: '64f... (MongoDB ObjectId)', label: 'ID del usuario' }, action: () => userId ? run('id', 'GET', `/users/${userId}`) : notify('Ingresá un ID de usuario.', 'error') },
    { key: 'email', title: '4) GET · Usuario por email', method: 'GET', path: email ? `/users?email=${encodeURIComponent(email)}` : '/users?email=usuario@email.com', description: 'Filtra usuarios usando el parámetro de consulta email.', input: { value: email, set: setEmail, placeholder: 'usuario@email.com', label: 'Email del usuario' }, action: () => email ? run('email', 'GET', `/users?email=${encodeURIComponent(email)}`) : notify('Ingresá un email.', 'error') },
  ]
  return <main>
    <nav className="side-nav" aria-label="Navegación de pruebas">
      <span>IR A</span>
      <a href="#login"><b>01</b><em>Login</em></a>
      <a href="#all"><b>02</b><em>Todos</em></a>
      <a href="#id"><b>03</b><em>Por ID</em></a>
      <a href="#email"><b>04</b><em>Por email</em></a>
      <a href="#create"><b>05</b><em>Crear</em></a>
      <a href="#update"><b>06</b><em>Actualizar</em></a>
      <a href="#delete"><b>07</b><em>Eliminar</em></a>
      <a href="#history"><b>↳</b><em>Historial</em></a>
    </nav>
    <header className="hero"><div><p className="eyebrow">CRUD USER BACKEND · API TESTER</p><h1>Probá cada ruta<br/><em>sin salir del navegador.</em></h1><p className="subtitle">Panel de prueba para la API REST con JWT. Los resultados se conservan durante esta sesión.</p></div><div className="server"><label>URL del backend</label><input value={baseUrl} onChange={e => setBaseUrl(e.target.value)} /><span><i /> Puerto 7000</span></div></header>
    <section className="token-bar"><div><small>AUTHORIZATION</small><strong>{token ? 'Token JWT listo para las rutas protegidas' : 'Iniciá sesión para cargar el token JWT'}</strong></div><code>{token || 'Sin token'}</code><CopyButton value={token} label="Copiar token" /><button className="clear" onClick={clearAllResults}>Limpiar respuestas</button></section>
    <section id="login" className="test-card login-card"><div className="section-heading"><span className="number">01</span><div><p>AUTHENTICATION</p><h2>1) LOGIN</h2><span>Obtiene un token JWT para autorizar las demás pruebas.</span></div><span className={methodClass('POST')}>POST</span></div><div className="form-row"><label>Email<input type="email" value={login.email} onChange={e => updateLoginField('email', e.target.value)} /></label><label>Contraseña<div className="password-field"><input type={showPassword ? 'text' : 'password'} value={login.password} onChange={e => updateLoginField('password', e.target.value)} /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Ocultar' : 'Ver'}</button></div></label><button className="run" onClick={() => run('login', 'POST', '/auth/login', loginBody, true)}>▶ Ejecutar login</button>{token && <button className="logout" onClick={logout}>↪ Cerrar sesión</button>}</div><label>Body (JSON editable)<textarea className="body-editor" value={loginBody} onChange={e => setLoginBody(e.target.value)} spellCheck="false" /></label><RequestPreview method="POST" url={url('/auth/login')} headers={{ 'Content-Type': 'application/json' }} body={loginBody}/><Result result={results.login} token={results.login?.token} onClear={() => clearResult('login')}/></section>
    {tests.map(t => <Fragment key={t.key}><hr className="section-separator"/><section id={t.key} className="test-card"><div className="section-heading"><span className="number">{String(Number(t.key === 'all' ? 2 : t.key === 'id' ? 3 : 4)).padStart(2, '0')}</span><div><p>USERS</p><h2>{t.title}</h2><span>{t.description}</span></div><span className={methodClass(t.method)}>{t.method}</span></div>{t.input && <div className="one-input"><label>{t.input.label}<input value={t.input.value} onChange={e => t.input.set(e.target.value)} placeholder={t.input.placeholder}/></label><button className="run" onClick={t.action}>▶ Ejecutar request</button></div>}{!t.input && <button className="run right" onClick={t.action}>▶ Ejecutar request</button>}<RequestPreview method={t.method} url={url(t.path)} headers={protectedHeaders}/><Result result={results[t.key]} onClear={() => clearResult(t.key)}/></section></Fragment>)}
    <hr className="section-separator"/><section id="create" className="test-card"><div className="section-heading"><span className="number">05</span><div><p>USERS</p><h2>5) POST · Crear usuario</h2><span>Crea un usuario con los campos requeridos por la API.</span></div><span className={methodClass('POST')}>POST</span></div><label>Body (JSON editable)<textarea value={createBody} onChange={e => setCreateBody(e.target.value)} spellCheck="false" /></label><button className="run right" onClick={() => run('create', 'POST', '/users', createBody)}>▶ Crear usuario</button><RequestPreview method="POST" url={url('/users')} headers={protectedHeaders} body={createBody}/><Result result={results.create} onClear={() => clearResult('create')}/></section>
    <hr className="section-separator"/><section id="update" className="test-card"><div className="section-heading"><span className="number">06</span><div><p>USERS</p><h2>6) PUT · Actualizar usuario</h2><span>Modifica campos del usuario indicado.</span></div><span className={methodClass('PUT')}>PUT</span></div><div className="one-input"><label>ID del usuario<input value={userId} onChange={e => setUserId(e.target.value)} placeholder="64f... (MongoDB ObjectId)" /></label></div><label>Body (JSON editable)<textarea value={updateBody} onChange={e => setUpdateBody(e.target.value)} spellCheck="false" /></label><button className="run right" onClick={() => userId ? run('update', 'PUT', `/users/${userId}`, updateBody) : notify('Ingresá un ID de usuario.', 'error')}>▶ Actualizar usuario</button><RequestPreview method="PUT" url={url(userId ? `/users/${userId}` : '/users/:id')} headers={protectedHeaders} body={updateBody}/><Result result={results.update} onClear={() => clearResult('update')}/></section>
    <hr className="section-separator"/><section id="delete" className="test-card danger-card"><div className="section-heading"><span className="number">07</span><div><p>USERS</p><h2>7) DELETE · Eliminar usuario</h2><span>Elimina definitivamente el usuario indicado.</span></div><span className={methodClass('DELETE')}>DELETE</span></div><div className="one-input"><label>ID del usuario<input value={userId} onChange={e => setUserId(e.target.value)} placeholder="64f... (MongoDB ObjectId)" /></label><button className="run delete" onClick={() => userId ? run('delete', 'DELETE', `/users/${userId}`) : notify('Ingresá un ID de usuario.', 'error')}>▶ Eliminar usuario</button></div><RequestPreview method="DELETE" url={url(userId ? `/users/${userId}` : '/users/:id')} headers={protectedHeaders}/><Result result={results.delete} onClear={() => clearResult('delete')}/></section>
    <hr className="section-separator"/><section id="history" className="history"><div className="history-heading"><div><p>SESSION LOG</p><h2>Historial de requests</h2></div><button className="clear" onClick={() => setHistory([])}>Limpiar historial</button></div>{history.length ? <div className="history-list">{history.map(h => <div className="history-row" key={h.id}><span className={methodClass(h.method)}>{h.method}</span><code>{h.target}</code><span className={h.ok ? 'ok' : 'bad'}>HTTP {h.status}</span><span>{h.time} ms</span><time>{h.at}</time></div>)}</div> : <p className="empty-history">Todavía no realizaste requests en esta sesión.</p>}</section>
    {toast && <div className={`toast ${toast.type}`}>{toast.type === 'success' ? '✓' : '!'} {toast.message}</div>}
  </main>
}
export default App
