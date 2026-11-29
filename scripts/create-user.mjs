import { createInterface } from 'node:readline/promises';
import passwordPrompt from '@inquirer/password';
import { openDatabase } from '../server/db.mjs';
import { createUser, normalizeAlias, knownRole, validatePassword } from '../server/passwords.mjs';

const help = 'Uso: node scripts/create-user.mjs\nEntrada interactiva: alias, rol (ciudadano/administrador), contraseña y confirmación ocultas.\nNo se admiten credenciales por argumentos, entorno ni entrada redirigida. DB_PATH selecciona la base privada.\n';
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  process.stdout.write(help);
} else if (args.length || !process.stdin.isTTY || !process.stdout.isTTY || Object.keys(process.env).some(key => /password|passwd|passphrase/i.test(key))) {
  console.error('Se requiere una terminal interactiva sin credenciales externas.');
  process.exitCode = 1;
} else {
  let db; let lines;
  try {
    lines = createInterface({ input: process.stdin, output: process.stdout });
    lines.on('SIGINT', () => lines.close());
    const alias = normalizeAlias(await lines.question('Alias ficticio: '));
    const role = await lines.question('Rol (ciudadano/administrador): ');
    lines.close(); lines = undefined;
    if (!knownRole(role)) throw new Error();
    const password = await passwordPrompt({ message: 'Contraseña:', mask: false, toggleMask: false });
    const confirmation = await passwordPrompt({ message: 'Confirmar contraseña:', mask: false, toggleMask: false });
    validatePassword(password);
    if (password !== confirmation) throw new Error();
    // No abrir ni crear una base antes de validar todos los datos.
    db = openDatabase(process.env.DB_PATH);
    await createUser(db, { alias, role, password });
    console.log('Cuenta ficticia creada.');
  } catch {
    console.error('No se pudo crear la cuenta.');
    process.exitCode = 1;
  } finally {
    lines?.close();
    if (db?.open) db.close();
  }
}
