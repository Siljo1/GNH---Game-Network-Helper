// Remove only the exact retired sources shipped by older GNH builds.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const retired = [
  {"path": "src-tauri/src/games/profiles/atomic_bomberman_remake_2.rs", "sha256": "5f32ca3a3513fe406529befc4a1a1859b7289fd1dcb8882968fea6bacf3d69eb"},
  {
    "path": "shared/account-panel.ts",
    "sha256": "01d40c1418b5e1ccbbae99b502e18f9539a256910143b463da4e0790fa0cb877"
  },
  {
    "path": "shared/website_auth.rs",
    "sha256": "45582d7d2bee45e6d64fdc66f8c9c38000b3eefe8e1c0d39ccaf0c7ab61eb78c"
  },
  {
    "path": "shared/website_account_store.rs",
    "sha256": "4f7971de30fa129ccf5c6575523aee76e2c0a99d95c9f183587704ae1c7a311e"
  },
  {
    "path": "src/dedicated-terraria-panel.ts",
    "sha256": "2706c5fce43abdb54c8d8845bf69ce045f7658d89c18c8f56592afd26592520c"
  },
  {
    "path": "src-tauri/src/dedicated_terraria.rs",
    "sha256": "66fab5a906e9d2fdc2d955d6ad2e6ea69b042973abbc791c84e37c8027b4facf"
  },
  {
    "path": "tools/check-account-store.cjs",
    "sha256": "74ab59d89a372eca83c8b3edb2b60c1d425c972d8c807a5e05f5d68181cf56d5"
  },
  {
    "path": "tools/check-account-ui.cjs",
    "sha256": "363dd5cada72227fc507bc2fbd82bf48ad18e270b9a5388d51c4986e6e5d7fe5"
  },
  {
    "path": "tools/check-managed-terraria.cjs",
    "sha256": "242e3c76e7bc0fec5f5248b327c1b4103a4e471f3aecdec6bbe67c2d55f1a687"
  },
  {
    "path": "tools/check-terraria-panel.cjs",
    "sha256": "1ca51dbf3e9165d58bbb2a786909270ad5b839de864ad6add8a47b58217a6c03"
  },
  {
    "path": "tools/tests/managed-terraria.rs",
    "sha256": "d6d51481ab99912e40a20cc0ff163933af05e762fca62babfc274adbbc5ce96f"
  },
  {"path": "src-tauri/src/games/profiles/toca2.rs", "sha256": "6208c02a26240f786dbf2dc5f64170506d4a3433515460c2a46ce48d86bf9af4"}
].filter(entry => !process.argv.includes('--fpc-only') || entry.path.endsWith('/toca2.rs') || entry.path === 'src-tauri/src/games/profiles/atomic_bomberman_remake_2.rs');
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (pkg.name !== 'GNH-Pcem-Helper' || !['0.7.105','0.7.106','0.7.107','0.7.118','0.7.119','0.7.120','0.7.121','0.7.122','0.7.123','0.7.124','0.7.125','0.7.126','0.7.127','0.7.128','0.7.129','0.7.130','0.7.131','0.7.132','0.7.133','0.7.134','0.7.141','0.7.142','0.7.143','0.7.144','0.7.145','0.7.146','0.7.147','0.7.148','0.7.149','0.7.150','0.7.151','0.7.152','0.7.153','0.7.154','0.7.155','0.7.156','0.7.157','0.7.158','0.7.159','0.7.160','0.7.161','0.7.162','0.7.164','0.7.165','0.7.166','0.7.167','0.7.168','0.7.169','0.7.170','0.7.171','0.7.172'].includes(pkg.version)) throw Error('Run this cleanup from the patched GNH 0.7.149 project after copying the patch.');
  const remove = [];
  for (const entry of retired) {
    const file = path.join(root, entry.path);
    if (!fs.existsSync(file)) continue;
    if (!fs.lstatSync(file).isFile()) throw Error('Not an ordinary source file: ' + entry.path);
    const bytes = fs.readFileSync(file);
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    const normalized = entry.path.endsWith('/toca2.rs') && crypto.createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
    if (hash !== entry.sha256 && normalized !== entry.sha256) throw Error('Locally modified file kept; check it before removal: ' + entry.path);
    remove.push(file);
  }
  for (const file of remove) fs.unlinkSync(file);
  console.log(`Removed ${remove.length} retired source/test files. Game settings, worlds and server arguments were kept.`);
} catch (error) { console.error(String(error)); process.exitCode = 1; }
