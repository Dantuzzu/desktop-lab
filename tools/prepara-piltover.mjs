import {build} from 'esbuild';
await build({
  stdin:{contents:"export {getCodeFromDeck,getDeckFromCode} from '@piltoverarchive/riftbound-deck-codes';",resolveDir:process.cwd()},
  bundle:true,format:'esm',platform:'browser',outfile:'src/piltover-generato.js'
});
