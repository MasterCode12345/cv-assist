/** Ghi tài liệu OpenAPI (sinh từ schema Zod) vào docs/cv-assist/openapi.json. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildOpenApiDocument } from '../openapi/document.js';

const out = fileURLToPath(new URL('../../../../docs/cv-assist/openapi.json', import.meta.url));
writeFileSync(out, `${JSON.stringify(buildOpenApiDocument(), null, 2)}\n`);
console.log(`Đã ghi ${out}`);
