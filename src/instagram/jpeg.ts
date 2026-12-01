/* O JPEG de publicação (1.2.0): a API do Instagram só aceita JPEG, e o
   PNG (a arte sem foto, ou a que veio pronta do Figma) ganha um ao
   lado, na mesma resolução, com o fundo branco onde houver
   transparência. O PNG continua sendo o que se baixa. */
export async function jpegDePublicacao(arq: Blob, qualidade = 0.95): Promise<Blob> {
  const bmp = await createImageBitmap(arq);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d'); if (!x) throw new Error('sem canvas');
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); // auditar: ok, cor de canvas, precisa ser literal
  x.drawImage(bmp, 0, 0);
  bmp.close?.();
  return await new Promise<Blob>((ok, erro) => c.toBlob(b => b ? ok(b) : erro(new Error('o navegador não gerou o JPEG')), 'image/jpeg', qualidade));
}
