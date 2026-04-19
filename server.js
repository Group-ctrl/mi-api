const express = require('express')
const Database = require('better-sqlite3')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')

const app = express()
app.use(express.json())

const db = new Database('tareas.db')
const JWT_SECRET = 'clave-secreta-123' // En producción esto va en una variable de entorno

// Crear tablas si no existen
db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tareas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo TEXT NOT NULL,
    prioridad TEXT DEFAULT 'normal',
    completada INTEGER DEFAULT 0,
    creada_en TEXT DEFAULT (datetime('now')),
    usuario_id INTEGER,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
  );
`)

// ─── MIDDLEWARE ───────────────────────────────────────────
// Esta función se ejecuta ANTES de los endpoints protegidos
// Verifica que el token sea válido, si no rechaza el request
function autenticar(req, res, next) {
  const header = req.headers.authorization  // Ej: "Bearer eyJhbG..."
  if (!header) return res.status(401).json({ error: 'Token requerido' })

  const token = header.split(' ')[1]  // Quedarse solo con el token sin "Bearer"
  try {
    req.usuario = jwt.verify(token, JWT_SECRET)  // Verificar y decodificar
    next()  // Todo ok, seguir al endpoint
  } catch {
    res.status(401).json({ error: 'Token inválido o expirado' })
  }
}

// ─── AUTH ─────────────────────────────────────────────────

// Registro: crear cuenta nueva
app.post('/auth/registro', async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ error: 'Email y password requeridos' })

  // bcrypt convierte "mipassword" en algo como "$2a$10$xyz..." — nunca se guarda en texto plano
  const hash = await bcrypt.hash(password, 10)

  try {
    const result = db.prepare('INSERT INTO usuarios (email, password) VALUES (?, ?)').run(email, hash)
    res.status(201).json({ id: result.lastInsertRowid, email })
  } catch {
    res.status(400).json({ error: 'El email ya está registrado' })
  }
})

// Login: verificar credenciales y devolver token
app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body
  const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email)

  if (!usuario) return res.status(401).json({ error: 'Credenciales inválidas' })

  const valido = await bcrypt.compare(password, usuario.password)
  if (!valido) return res.status(401).json({ error: 'Credenciales inválidas' })

  // Generar token que expira en 7 días
  const token = jwt.sign({ userId: usuario.id, email: usuario.email }, JWT_SECRET, { expiresIn: '7d' })
  res.json({ token })
})

// Ver mis datos (requiere estar logueado)
app.get('/auth/me', autenticar, (req, res) => {
  const usuario = db.prepare('SELECT id, email FROM usuarios WHERE id = ?').get(req.usuario.userId)
  res.json(usuario)
})

// ─── TAREAS (todas protegidas) ────────────────────────────

app.get('/tareas', autenticar, (req, res) => {
  // Cada usuario solo ve SUS tareas
  const tareas = db.prepare('SELECT * FROM tareas WHERE usuario_id = ?').all(req.usuario.userId)
  res.json(tareas)
})

app.post('/tareas', autenticar, (req, res) => {
  const { titulo, prioridad } = req.body
  if (!titulo) return res.status(400).json({ error: 'El título es obligatorio' })

  const result = db.prepare(
    'INSERT INTO tareas (titulo, prioridad, usuario_id) VALUES (?, ?, ?)'
  ).run(titulo, prioridad || 'normal', req.usuario.userId)

  const tarea = db.prepare('SELECT * FROM tareas WHERE id = ?').get(result.lastInsertRowid)
  res.status(201).json(tarea)
})

app.patch('/tareas/:id', autenticar, (req, res) => {
  const tarea = db.prepare('SELECT * FROM tareas WHERE id = ? AND usuario_id = ?').get(req.params.id, req.usuario.userId)
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' })

  const { titulo, prioridad, completada } = req.body
  db.prepare(`
    UPDATE tareas SET
      titulo = COALESCE(?, titulo),
      prioridad = COALESCE(?, prioridad),
      completada = COALESCE(?, completada)
    WHERE id = ? AND usuario_id = ?
  `).run(titulo, prioridad, completada !== undefined ? (completada ? 1 : 0) : null, req.params.id, req.usuario.userId)

  res.json(db.prepare('SELECT * FROM tareas WHERE id = ?').get(req.params.id))
})

app.delete('/tareas/:id', autenticar, (req, res) => {
  const tarea = db.prepare('SELECT * FROM tareas WHERE id = ? AND usuario_id = ?').get(req.params.id, req.usuario.userId)
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' })
  db.prepare('DELETE FROM tareas WHERE id = ?').run(req.params.id)
  res.status(204).send()
})

app.listen(3000, () => {
  console.log('Servidor corriendo en http://localhost:3000')
})
