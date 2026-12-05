/**
 * Calcula o score de visibilidade (0 a 100) e o selo de destaque de um imóvel.
 * Corretores com CRECI válido e autorização têm base 65 e destaque automático.
 * Proprietários diretos começam em 20 e conquistam destaque ao atingir score >= 80.
 */
export const calcularScoreImovel = ({
  papelAnunciante,
  temCreciValido = false,
  autorizacaoAnuncio = false,
  qtdFotos = 0,
  qtdVideos = 0,
  temDocImovel = false,
  temDocProprietario = false,
} = {}) => {
  const fotosValidas = Math.min(Math.max(0, Number(qtdFotos) || 0), 5);
  const possuiVideo = (Number(qtdVideos) || 0) >= 1;
  const possuiDocImovel = Boolean(temDocImovel);
  const possuiDocProprietario = Boolean(temDocProprietario);
  const corretorHabilitado =
    papelAnunciante === 'corretor' &&
    Boolean(temCreciValido) &&
    Boolean(autorizacaoAnuncio);

  if (corretorHabilitado) {
    const base = 65;
    const pontosFotos = fotosValidas * 3;
    const pontosVideo = possuiVideo ? 10 : 0;
    const pontosDocImovel = possuiDocImovel ? 10 : 0;
    const score = Math.min(100, base + pontosFotos + pontosVideo + pontosDocImovel);

    const faltantes = [];
    if (fotosValidas < 5) faltantes.push(`Adicione mais ${5 - fotosValidas} foto(s) para pontuação máxima de galeria`);
    if (!possuiVideo) faltantes.push('Adicione 1 vídeo tour (+10 pts)');
    if (!possuiDocImovel) faltantes.push('Envie documento/matrícula do imóvel (+10 pts)');

    return {
      score,
      destaque: 1,
      detalhamento: {
        regra: 'corretor_creci',
        base,
        pontosFotos,
        pontosVideo,
        pontosDocImovel,
        pontosDocProprietario: 0,
        faltantes,
      },
    };
  }

  const base = 20;
  const pontosFotos = fotosValidas * 5;
  const pontosVideo = possuiVideo ? 20 : 0;
  const pontosDocImovel = possuiDocImovel ? 20 : 0;
  const pontosDocProprietario = possuiDocProprietario ? 15 : 0;
  const score = Math.min(
    100,
    base + pontosFotos + pontosVideo + pontosDocImovel + pontosDocProprietario
  );
  const destaque = score >= 80 ? 1 : 0;

  const faltantes = [];
  if (fotosValidas < 5) faltantes.push(`Adicione mais ${5 - fotosValidas} foto(s) (+${(5 - fotosValidas) * 5} pts)`);
  if (!possuiVideo) faltantes.push('Adicione 1 vídeo do imóvel (+20 pts)');
  if (!possuiDocImovel) faltantes.push('Envie comprovante/matrícula do imóvel (+20 pts)');
  if (!possuiDocProprietario) faltantes.push('Envie documento de identificação do proprietário (+15 pts)');

  return {
    score,
    destaque,
    detalhamento: {
      regra: 'proprietario_direto',
      base,
      pontosFotos,
      pontosVideo,
      pontosDocImovel,
      pontosDocProprietario,
      faltantes,
    },
  };
};

export default calcularScoreImovel;
