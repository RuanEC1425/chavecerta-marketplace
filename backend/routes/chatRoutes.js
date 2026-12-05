import { Router } from 'express';
import { exigirLogin } from '../middlewares/auth.js';
import {
  listarConversas,
  criarOuObterConversa,
  listarMensagensConversa,
  enviarMensagem,
} from '../controllers/chatController.js';

const router = Router();

router.use(exigirLogin);

router.get('/', exigirLogin, listarConversas);
router.post('/', exigirLogin, criarOuObterConversa);
router.get('/:id/mensagens', exigirLogin, listarMensagensConversa);
router.post('/:id/mensagens', exigirLogin, enviarMensagem);

export default router;
