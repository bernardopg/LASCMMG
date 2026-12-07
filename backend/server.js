/**
 * LASCMMG Tournament Management System
 * Main Server Application
 *
 * This is the main entry point for the LASCMMG backend server.
 * It configures Express, security middleware, static file serving,
 * and API routes.
 *
 * @version 1.2.0
 * @license MIT
 */

// backend/.env tem prioridade; o .env da raiz do projeto preenche o que faltar.
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const { randomUUID } = require('crypto');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./lib/config/swagger');
const csrfMiddleware = require('./lib/middleware/csrfMiddleware');
const honeypot = require('./lib/middleware/honeypot');
const fs = require('fs');
const { createServer } = require('http');
const { Server } = require('socket.io');
const {
  PORT: envPort,
  NODE_ENV,
  CORS_ORIGIN,
  RATE_LIMIT,
  COOKIE_SECRET, // Importar COOKIE_SECRET
} = require('./lib/config/config');
const { globalErrorHandler } = require('./lib/middleware/errorHandler');
const { applyDatabaseMigrations } = require('./lib/db/db-init');
const { connectToRedis } = require('./lib/db/redisClient'); // Import Redis connection
const performanceInitializer = require('./lib/performance/performanceInitializer');
const { logger, httpLogger } = require('./lib/logger/logger');

const app = express();
const port = envPort || 3000;
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin:
      NODE_ENV === 'production' ? CORS_ORIGIN : ['http://localhost:5173', 'http://localhost:5174'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Request-ID',
      'X-Requested-With',
    ],
    exposedHeaders: ['Content-Disposition', 'X-Request-ID'],
    credentials: true,
  },
});

// Inicializa o serviço de notificações com o Socket.IO
const notificationService = require('./lib/services/notificationService');
notificationService.init(io);

// Atrás de proxy reverso em produção: necessário para req.ip e req.secure corretos.
if (NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use((req, res, next) => {
  // Só aceita IDs de requisição do cliente em formato seguro, pois o valor vai para os logs.
  const clientRequestId = req.headers['x-request-id'];
  const requestId =
    typeof clientRequestId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(clientRequestId)
      ? clientRequestId
      : randomUUID();
  req.id = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
});

app.use(httpLogger);

if (NODE_ENV !== 'production') {
  logger.info('Servidor rodando em modo de desenvolvimento');
} else {
  logger.info('Servidor rodando em modo de produção');

  app.use((req, res, next) => {
    if (!req.secure) {
      return res.redirect(308, 'https://' + req.hostname + req.originalUrl);
    }
    next();
  });
}

// Em desenvolvimento o Vite injeta scripts inline e usa WebSocket para HMR.
const isProduction = NODE_ENV === 'production';
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: isProduction ? ["'self'"] : ["'self'", "'unsafe-inline'"],
        // Atributos style inline são usados por bibliotecas de animação e gráficos.
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: isProduction ? ["'self'"] : ["'self'", 'ws:', 'http://localhost:*'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
    originAgentCluster: true,
  })
);

app.use(
  cors({
    origin:
      NODE_ENV === 'production' ? CORS_ORIGIN : ['http://localhost:5173', 'http://localhost:5174'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Request-ID',
      'X-Requested-With',
    ],
    exposedHeaders: ['Content-Disposition', 'X-Request-ID'],
    credentials: true,
    maxAge: 86400,
  })
);

app.use(cookieParser(COOKIE_SECRET));

// Os parsers de corpo vêm antes dos middlewares que leem req.body
// (limiter de login, honeypot e validações).
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: RATE_LIMIT.windowMs,
  max: RATE_LIMIT.max,
  message: {
    success: false,
    message: 'Muitas requisições deste IP, tente novamente após 15 minutos',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const LOGIN_PATHS = ['/api/login', '/api/auth/login', '/api/users/login'];

app.use((req, res, next) => {
  if (
    LOGIN_PATHS.some((loginPath) => req.path.startsWith(loginPath)) ||
    req.path.startsWith('/api/csrf-token') // Exclude CSRF token route from general API limiter
  ) {
    return next();
  }
  apiLimiter(req, res, next);
});

// Limiter específico para rotas de login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'Muitas tentativas de login deste IP. Tente novamente após 15 minutos.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const username = req.body && typeof req.body.username === 'string' ? req.body.username : '';
    // ipKeyGenerator agrupa endereços IPv6 por sub-rede, para que um cliente
    // não escape do limite trocando de endereço dentro do próprio bloco.
    const ip = ipKeyGenerator(req.ip);
    return username ? `${ip}-${username}`.toLowerCase() : ip;
  },
  skip: (req) => req.method === 'OPTIONS',
});
app.use(LOGIN_PATHS, loginLimiter);

app.use(csrfMiddleware.csrfProtection);

app.use(honeypot.middleware);

const oneDay = 86400000;

/**
 * Configure response headers based on file type
 * This improves security by setting correct MIME types and preventing MIME sniffing
 */
const setContentTypeHeaders = (res, filePath) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const ext = path.extname(filePath).toLowerCase();

  if (ext === '.css') {
    res.setHeader('Content-Type', 'text/css; charset=UTF-8');
  } else if (ext === '.js') {
    res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
  } else if (ext === '.png') {
    res.setHeader('Content-Type', 'image/png');
  } else if (ext === '.jpg' || ext === '.jpeg') {
    res.setHeader('Content-Type', 'image/jpeg');
  } else if (ext === '.svg') {
    res.setHeader('Content-Type', 'image/svg+xml');
  } else if (ext === '.ico') {
    res.setHeader('Content-Type', 'image/x-icon');
  }
};

// Build de produção do frontend (gerado por `npm run build --prefix frontend-react`).
const FRONTEND_DIST = path.join(__dirname, '../frontend-react/dist');
const FRONTEND_INDEX = path.join(FRONTEND_DIST, 'index.html');
const hasFrontendBuild = fs.existsSync(FRONTEND_INDEX);

if (hasFrontendBuild) {
  app.use(
    express.static(FRONTEND_DIST, {
      index: false,
      maxAge: oneDay,
      setHeaders: (res, filePath) => {
        setContentTypeHeaders(res, filePath);
        // O service worker e o HTML não podem ficar presos em cache.
        if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
} else {
  logger.warn(
    { component: 'Server', path: FRONTEND_DIST },
    'Build do frontend não encontrado. Rode `npm run build --prefix frontend-react` ou use o servidor do Vite (npm run dev).'
  );
}

const authRoutes = require('./routes/auth');
const tournamentRoutes = require('./routes/tournaments.js');
const securityRoutes = require('./routes/security.js');
const adminRoutes = require('./routes/admin'); // Novo router para admin
const backupRoutes = require('./routes/backup'); // Rotas de backup
const scoresRoutes = require('./routes/scores'); // Novo router para scores
const playerRoutes = require('./routes/player'); // Import player routes
const userRoutes = require('./routes/users'); // Added for user routes
const performanceRoutes = require('./routes/performance'); // Performance monitoring routes
// const statsRoutes = require('./routes/stats'); // Removido pois as rotas foram movidas

// Registra as alterações feitas por administradores (Log de Atividades).
app.use('/api', require('./lib/middleware/activityAudit').activityAudit);
app.use('/api', authRoutes);
app.use('/api/tournaments', tournamentRoutes); // Agora inclui as rotas de estatísticas de torneio e jogador
app.use('/api/system', securityRoutes);
app.use('/api/admin', adminRoutes); // Montar as rotas de admin
app.use('/api/admin/backup', backupRoutes); // Montar as rotas de backup
app.use('/api/admin/performance', performanceRoutes); // Performance monitoring routes
app.use('/api/scores', scoresRoutes); // Montar as rotas de scores
app.use('/api/players', playerRoutes); // Mount player routes
app.use('/api/users', userRoutes); // Use the user routes
// app.use('/api/stats', statsRoutes); // Removido pois as rotas foram movidas

// Endpoint to provide CSRF token to SPA clients
app.get('/api/csrf-token', csrfMiddleware.csrfProvider, (req, res) => {
  // The csrfProvider middleware has set the cookie.
  // Optionally send the token in the response body if needed by the client,
  // though reading from the cookie is typical for subsequent requests.
  res.status(200).json({
    success: true,
    message: 'CSRF token provided.',
    csrfToken: res.locals.csrfToken, // res.locals.csrfToken is set by csrfProvider
  });
});

// API Documentation with Swagger UI
app.use(
  '/api-docs',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'LASCMMG API Documentation',
  })
);

// Swagger JSON endpoint
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

/**
 * @swagger
 * /ping:
 *   get:
 *     summary: Quick health check
 *     description: Simple endpoint for quick availability checking
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server is running
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *                 message:
 *                   type: string
 *                   example: pong
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
app.get('/ping', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'pong',
    timestamp: new Date().toISOString(),
  });
});

/**
 * @swagger
 * /api/health:
 *   get:
 *     summary: Comprehensive health check
 *     description: Detailed health status of all system components
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: System is healthy or degraded but operational
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthStatus'
 *       503:
 *         description: System is unhealthy
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthStatus'
 */
const { performHealthCheck } = require('./lib/services/healthCheckService');
app.get('/api/health', async (req, res) => {
  try {
    const healthStatus = await performHealthCheck();
    res.status(healthStatus.httpStatus).json(healthStatus);
  } catch (error) {
    logger.error({ component: 'HealthCheck', error: error.message }, 'Health check endpoint error');
    res.status(500).json({
      status: 'error',
      message: 'Health check failed',
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint API não encontrado.' });
});

// Fallback da SPA: qualquer rota de navegação recebe o index.html do build.
app.get('/{*splat}', (req, res, next) => {
  if (path.extname(req.path).length > 0 && !req.path.endsWith('.html')) {
    return next();
  }

  if (!hasFrontendBuild) {
    return res.status(404).json({
      success: false,
      message:
        'Frontend não disponível neste servidor. Em desenvolvimento, use o servidor do Vite.',
    });
  }

  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(FRONTEND_INDEX);
});

// O handler de erros precisa ser o último middleware registrado.
app.use(globalErrorHandler);

/**
 * Starts the server with proper initialization of dependencies
 * Sets up graceful shutdown and error handling
 */
async function startServer() {
  try {
    await applyDatabaseMigrations();
    // Corrige contadores de jogadores gravados antes do recálculo automático.
    await require('./lib/models/scoreModel')
      .recalculatePlayerStats()
      .catch((err) =>
        logger.error({ err }, 'Falha ao recalcular estatísticas dos jogadores na inicialização.')
      );
    await connectToRedis(); // Initialize Redis connection

    // Initialize performance optimizations
    try {
      await performanceInitializer.initialize();
      logger.info('Sistema de performance inicializado com sucesso');
    } catch (err) {
      logger.warn(
        { err },
        'Falha ao inicializar sistema de performance, continuando sem otimizações'
      );
    }

    // Initialize backup system
    try {
      const backupManager = require('./lib/backup/backupManager');
      await backupManager.initialize();
      logger.info('Sistema de backup inicializado com sucesso');
    } catch (err) {
      logger.warn(
        { err },
        'Falha ao inicializar sistema de backup, continuando sem backups automáticos'
      );
    }

    const server = httpServer.listen(port, () => {
      logger.info(`Servidor rodando em http://localhost:${port}`);
    });

    process.on('SIGTERM', () => {
      logger.info('SIGTERM recebido. Encerrando servidor graciosamente...');
      server.close(() => {
        logger.info('Servidor encerrado.');
        process.exit(0);
      });

      setTimeout(() => {
        logger.error('Tempo limite de encerramento excedido. Forçando saída.');
        process.exit(1);
      }, 10000);
    });
  } catch (error) {
    logger.fatal({ err: error }, 'Erro fatal ao iniciar o servidor:');
    process.exit(1);
  }
}

// Erros fora do ciclo de requisição deixam o processo em estado indefinido:
// registra e encerra para que o gerenciador de processos reinicie a aplicação.
function registerProcessHandlers() {
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Erro não capturado (uncaughtException):');
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Rejeição de Promise não tratada (unhandledRejection):');
  });
}

// Só inicia o servidor quando executado diretamente (node backend/server.js).
// Em testes, o app é importado sem abrir porta nem conectar em serviços externos.
if (require.main === module) {
  registerProcessHandlers();
  startServer();
}

module.exports = { app, httpServer, startServer };
