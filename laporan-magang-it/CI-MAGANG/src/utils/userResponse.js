const { ROLE_IDS } = require("./roles");

function publicUser(user) {
  const role = Object.keys(ROLE_IDS).find(
    (namaRole) => ROLE_IDS[namaRole] === user.roleId
  );

  return {
    id: user.id,
    username: user.username,
    nama: user.nama,
    email: user.email,
    role,
    roleId: user.roleId,
    roleName: user.role.nama,
    aktif: user.aktif,
  };
}

module.exports = { publicUser };