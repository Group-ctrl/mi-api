const express = require('express')
const app = express()

app.use(express.json())

let tareas = []
let nextId = 1

// GET - listar todas las tareas
app.get('/tareas', (req, res) => {
  res.json(tareas)
})

// POST - crear una tarea nueva
app.post('/tareas', (req, res) => {
  const { titulo, prioridad } = req.body
  if (!titulo) {
    return res.status(400).json({ error: 'El título es obligatorio' })
  }
  const tarea = { id: nextId++, titulo, prioridad: prioridad || 'normal', completada: false }
  tareas.push(tarea)
  res.status(201).json(tarea)
})

// PATCH - marcar tarea como completada
app.patch('/tareas/:id', (req, res) => {
  const tarea = tareas.find(t => t.id === parseInt(req.params.id))
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' })
  Object.assign(tarea, req.body)
  res.json(tarea)
})

// DELETE - borrar una tarea
app.delete('/tareas/:id', (req, res) => {
  const index = tareas.findIndex(t => t.id === parseInt(req.params.id))
  if (index === -1) return res.status(404).json({ error: 'Tarea no encontrada' })
  tareas.splice(index, 1)
  res.status(204).send()
})

app.listen(3000, () => {
  console.log('Servidor corriendo en http://localhost:3000')
})
