import Fastify from 'fastify'
import cors from '@fastify/cors'
import { authRoutes } from './routes/auth.js';


const fastify = Fastify({
  logger: true
})

fastify.register(cors, {
  origin: process.env.CORS_ORIGIN || true,
})

fastify.register(authRoutes);

fastify.get('/', function (request, reply) {
  reply.send({ hello: 'world' })
})

fastify.listen(
  { port: Number(process.env.PORT) || 3000, host: process.env.HOST || '0.0.0.0' },
  (err) => {
    if (err) {
      fastify.log.error(err)
      process.exit(1)
    }
  }
)
