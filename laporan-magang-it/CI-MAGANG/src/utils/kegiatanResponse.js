function feedbackResponse(f) {
  return {
    id: f.id,
    kegiatanId: f.kegiatanId,
    isi: f.isi,
    penulis: f.penulis ? { id: f.penulis.id, nama: f.penulis.nama } : null,
    dibuatPada: f.dibuatPada,
  };
}

function kegiatanResponse(k) {
  return {
    id: k.id,
    pesertaId: k.pesertaId,
    tanggal: k.tanggal.toISOString().slice(0, 10),
    judul: k.judul,
    uraian: k.uraian,
    status: k.status,
    jenis: k.jenis ? { id: k.jenis.id, nama: k.jenis.nama } : undefined,
    peserta: k.peserta ? { id: k.peserta.id, userId: k.peserta.userId, nama: k.peserta.user?.nama } : undefined,
    feedback: k.feedback ? k.feedback.map(feedbackResponse) : undefined,
    dibuatPada: k.dibuatPada,
    diperbaruiPada: k.diperbaruiPada,
  };
}

module.exports = { kegiatanResponse, feedbackResponse };