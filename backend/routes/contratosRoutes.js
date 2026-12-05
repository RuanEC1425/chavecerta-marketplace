import { Router } from 'express';
import { exigirLogin, exigirPapel } from '../middlewares/auth.js';
import { upload } from '../middlewares/upload.js';
import {
  listarModelosContrato,
  criarModeloContrato,
  excluirModeloContrato,
  criarContrato,
  obterContratoPorId,
  assinarContrato,
} from '../controllers/contratosController.js';

const router = Router();

router.use(exigirLogin);

router.get('/modelos', exigirLogin, listarModelosContrato);
router.post('/modelos', exigirLogin, exigirPapel('corretor'), criarModeloContrato);
router.delete('/modelos/:id', exigirLogin, exigirPapel('corretor'), excluirModeloContrato);

router.post('/', exigirLogin, exigirPapel('corretor'), criarContrato);
router.get('/:id', exigirLogin, obterContratoPorId);
router.post('/:id/assinar', exigirLogin, upload.single('arquivo_pdf'), assinarContrato);

export default router;
