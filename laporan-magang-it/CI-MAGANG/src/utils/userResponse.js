function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    nama: user.nama,
    email: user.email,
    role: user.role.kode,
    roleName: user.role.nama,
    aktif: user.aktif,
  };
}

module.exports = { publicUser };
