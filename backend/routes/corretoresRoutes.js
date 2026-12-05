import { Router } from 'express';
import { exigirLogin } from '../middlewares/auth.js';
import {
  listarCorretores,
  buscarCorretorPorId,
  atualizarPerfilCorretor,
  avaliarCorretor,
} from '../controllers/corretoresController.js';

const router = Router();

router.get('/', listarCorretores);
// Rota estática antes de /:id para não colidir com parâmetro numérico
router.put('/perfil', exigirLogin, atualizarPerfilCorretor);
router.get('/:id', buscarCorretorPorId);
router.post('/:id/avaliacoes', exigirLogin, avaliarCorretor);

export default router;
