import { copyFile } from 'node:fs/promises';
import { constants } from 'node:fs';
try {
  await copyFile(
    new URL('../.env.example', import.meta.url),
    new URL('../.env', import.meta.url),
    constants.COPYFILE_EXCL,
  );
  console.log('.env oluşturuldu. Docker için: docker compose up --build -d');
} catch (e) {
  if (e.code === 'EEXIST') console.log('.env zaten var; korunuyor.');
  else throw e;
}
