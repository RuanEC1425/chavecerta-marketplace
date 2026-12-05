import { Router } from 'express';
import { exigirLogin, loginOpcional, exigirPapel } from '../middlewares/auth.js';
import { upload } from '../middlewares/upload.js';
import {
  listarOpcoesFiltros,
  listarImoveis,
  buscarImovelPorId,
  criarImovel,
  atualizarImovel,
  removerImovel,
  adicionarMidia,
  removerMidia,
  avaliarImovel,
} from '../controllers/imoveisController.js';

const router = Router();

// Rotas estáticas antes das rotas parametrizadas com :id
router.get('/filtros-opcoes', listarOpcoesFiltros);

router.get('/', listarImoveis);
router.get('/:id', loginOpcional, buscarImovelPorId);

router.post('/', exigirLogin, exigirPapel('corretor', 'proprietario'), criarImovel);
router.put('/:id', exigirLogin, atualizarImovel);
router.delete('/:id', exigirLogin, removerImovel);

router.post('/:id/midias', exigirLogin, upload.single('arquivo'), adicionarMidia);
router.delete('/:id/midias/:midiaId', exigirLogin, removerMidia);

router.post('/:id/avaliacoes', exigirLogin, avaliarImovel);

export default router;
