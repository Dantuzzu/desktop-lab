import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Data} from 'resedit';
import {risorsaLocale} from '../src/risorse-locali.js';

test('il launcher ha una sorgente ad alta risoluzione e dieci misure leggibili da Windows',()=>{
  const base=new URL('../src/grafica/',import.meta.url);
  const png=readFileSync(new URL('icona-tavolo.png',base));
  assert.equal(png.readUInt32BE(16),png.readUInt32BE(20));
  assert.ok(png.readUInt32BE(16)>=512);
  const ico=Data.IconFile.from(readFileSync(new URL('icona-tavolo.ico',base)));
  const misure=ico.icons.map(({data})=>{
    assert.equal(data.isRaw(),true);
    const frame=Buffer.from(data.bin);
    assert.equal(frame.readUInt32BE(16),frame.readUInt32BE(20));
    return frame.readUInt32BE(16);
  });
  assert.deepEqual(misure,[16,20,24,32,40,48,64,96,128,256]);
  assert.equal(risorsaLocale('/src/grafica/icona-tavolo.png').tipo,'image/png');
});
