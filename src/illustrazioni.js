
/* Tavole originali. Le tinte sono assegnate alle superfici del soggetto, prima dei dettagli. */
function flecks(casuale,colore,numero,xmin,xmax,ymin,ymax){
  return '<g fill="'+colore+'">'+Array.from({length:numero},()=>{
    const x=casuale(xmin,xmax),y=casuale(ymin,ymax),r=casuale(1,3);
    return '<path d="M'+x+' '+(y-r)+'l'+r+' '+r+' -'+r+' '+r+' -'+r+' -'+r+'Z" opacity=".'+casuale(3,8)+'"/>';
  }).join('')+'</g>';
}

export function ritrattoLux(casuale,luce,legenda){
  const variante=legenda?'#eadaff':'#fff0c1';
  return '<rect width="420" height="268" fill="#6ba6c1"/>'+
    '<path d="M0 16L420 0V103L0 187Z" fill="#bbebec"/>'+
    '<path d="M276 0L161 268H248L361 0Z" fill="'+variante+'" opacity=".65"/>'+
    '<path d="M317 0L213 268H229L349 0Z" fill="#fffbed" opacity=".8"/>'+
    '<path d="M0 78L68 38 121 63 120 231 0 263Z M355 36L420 18V268H343Z" fill="#315879"/>'+
    '<path d="M7 95L70 61 105 81V172L12 198Z M367 57L413 43V157L369 183Z" fill="#f1c766"/>'+
    '<path d="M19 97L70 69 95 86 72 117 20 154Z M380 79L408 50V123L378 156Z" fill="#fce8a9"/>'+
    '<path d="M0 239Q86 202 174 214Q259 182 420 150V268H0Z" fill="#5a88ac"/>'+
    '<path d="M0 260L420 185V221L26 268Z" fill="#a2c6c8"/>'+
    '<ellipse cx="227" cy="114" rx="78" ry="81" fill="'+variante+'" opacity=".38"/>'+
    '<path d="M91 268Q80 228 115 207L168 170Q164 153 176 122Q158 105 173 75Q184 41 225 33Q262 30 277 56Q299 75 295 106Q321 139 315 188L365 268Z" fill="#1e3c67"/>'+
    '<path d="M131 268L151 208 186 181 208 185 217 217 184 268Z M219 228L246 177 280 171 311 207 327 268 243 268Z" fill="#416fa1"/>'+
    '<path d="M179 136Q158 132 164 93Q175 48 216 36Q255 24 281 52Q304 80 294 116L310 152 283 177 260 155 258 97 231 69Q193 89 179 136Z" fill="#e1ae55"/>'+
    '<path d="M169 102Q185 50 224 39Q254 31 279 56Q257 51 237 56Q205 60 187 101L176 132Z M272 72Q305 97 289 133L303 151 285 155 274 136 279 108Z" fill="#fff0b5"/>'+
    '<path d="M193 105Q207 75 235 65L264 81L276 113 266 137 244 156 217 157 199 142Z" fill="#cc8e74"/>'+
    '<path d="M195 111Q204 83 234 70L258 82 269 108 259 123 241 140 218 143 205 133Z" fill="#f3bea0"/>'+
    '<path d="M233 88L263 92 267 105 251 102 236 104Z M219 128L248 124 243 137 219 141Z" fill="#ffdbb3"/>'+
    '<path d="M208 109Q216 102 226 106M246 101Q254 96 261 101M229 134Q238 137 248 131" fill="none" stroke="#573d5d" stroke-width="2.5" stroke-linecap="round"/>'+
    '<path d="M237 105L235 119 243 119" fill="none" stroke="#bd745f" stroke-width="2"/>'+
    '<path d="M147 205L172 175 196 186 176 213 155 229 125 229Z M246 182L275 165 313 190 326 207 289 213 266 201Z" fill="#c69455" stroke="#ffdda0" stroke-width="3"/>'+
    '<path d="M162 192L190 185 173 204 148 217Z M270 181L289 180 317 199 286 201Z" fill="#fff1bc"/>'+
    '<path d="M193 235L219 207 247 232 227 255Z" fill="#81d5db" stroke="#fff4c9" stroke-width="3"/>'+
    '<path d="M28 272L90 135 100 137 43 272Z M74 135L63 94 91 61 123 88 122 121 101 147Z" fill="#315575" stroke="#ffe0a1" stroke-width="3"/>'+
    '<path d="M91 67L109 98 99 138 77 103Z M72 100L116 99 M92 72L101 135" fill="#a4f5ff" stroke="#fffde8" stroke-width="2"/>'+
    '<path d="M0 170L91 100 45 169Z M91 100L175 83 130 106Z M90 101L138 142 122 137Z" fill="'+luce+'" opacity=".8"/>'+
    flecks(casuale,'#fff5b8',20,17,390,32,237);
}

export function ritrattoStudioso(casuale){
  return '<rect width="420" height="268" fill="#d3a65b"/>'+
    '<path d="M0 0H420V174L0 218Z" fill="#70423e"/>'+
    Array.from({length:3},(_,i)=>{
      const y=34+i*52;
      return '<path d="M0 '+(y+36)+'H420v8H0Z" fill="#3c3545"/>'+Array.from({length:24},(_,j)=>{
        const x=4+j*18,h=casuale(15,35),colore=['#d08951','#877987','#47736d','#d5aa60','#9c5552'][casuale(0,4)];
        return '<path d="M'+x+' '+(y+36-h)+'h'+casuale(8,15)+'v'+h+'h-12Z" fill="'+colore+'"/>';
      }).join('');
    }).join('')+
    '<path d="M234 0H420L349 164 218 181Z" fill="#ffdc8c" opacity=".60"/>'+
    '<path d="M328 22Q359 3 388 22V109H327Z" fill="#fff2b0" stroke="#a36c41" stroke-width="6"/>'+
    '<path d="M357 12V112M327 60H390" stroke="#c79458" stroke-width="4"/>'+
    '<path d="M56 207Q54 149 106 124Q85 121 65 96L51 67Q89 61 128 90Q156 65 188 85Q211 63 249 63Q247 105 219 122Q254 158 251 205Z" fill="#744f54"/>'+
    '<path d="M69 209Q79 147 130 136L183 143Q231 140 251 205Z" fill="#573e74"/>'+
    '<path d="M110 137L132 150 151 166 171 144 196 140 213 181 197 206 103 203Z" fill="#8460aa"/>'+
    '<path d="M89 106L64 78Q95 76 121 105L125 122Z M212 100Q229 74 245 75L229 105 208 120Z" fill="#dda180"/>'+
    '<path d="M104 116Q109 92 145 88Q183 80 211 110L214 133Q205 163 167 167Q124 172 110 147Z" fill="#e0a57b"/>'+
    '<path d="M110 119Q119 97 153 94Q178 91 199 106L206 126 186 145 153 155 125 142Z" fill="#f2bc8c"/>'+
    '<path d="M111 111Q114 84 146 84L160 68 182 80Q208 80 214 111L195 103 174 105 161 97 139 110Z" fill="#ecc984"/>'+
    '<path d="M112 125Q117 111 134 114Q150 112 154 126Q160 120 167 124Q171 109 188 109Q204 108 209 120Q210 137 194 140Q177 141 170 128H155Q145 145 125 143Q113 139 112 125Z" fill="none" stroke="#48374e" stroke-width="4"/>'+
    '<circle cx="137" cy="126" r="3" fill="#3b2b47"/><circle cx="190" cy="122" r="3" fill="#3b2b47"/>'+
    '<path d="M155 151Q169 158 182 148" fill="none" stroke="#8c484e" stroke-width="3" stroke-linecap="round"/>'+
    '<path d="M0 216L420 184V268H0Z" fill="#9e684c"/>'+
    '<path d="M0 244L420 208V218L0 255Z" fill="#d69365"/>'+
    '<path d="M148 222Q193 200 237 208Q282 186 352 199L330 239Q272 227 224 247L132 240Z" fill="#493953"/>'+
    '<path d="M151 215Q200 197 238 206Q283 187 348 195L325 231Q271 222 224 240L136 232Z" fill="#fff1c6"/>'+
    '<path d="M238 206L224 240M157 220Q191 209 225 213M151 225Q184 215 214 219M257 207Q295 197 330 202M250 213Q283 205 320 209" fill="none" stroke="#bd8a61" stroke-width="2"/>'+
    flecks(casuale,'#ffe9a8',13,214,397,28,193);
}

export function poroSullaNeve(casuale,colore){
  const dorso=colore==='#61824a'?'#d8ece6':'#cfeaff';
  return '<rect width="420" height="268" fill="#61bfdc"/>'+
    '<path d="M0 0H420V78Q280 54 201 78Q96 100 0 60Z" fill="#a7e6ea"/>'+
    '<path d="M0 142L62 79 114 99 187 43 247 96 317 72 420 138V233H0Z" fill="#6eb2ce"/>'+
    '<path d="M63 79L101 94 68 102 28 120Z M187 43L225 74 195 69 178 88 145 88Z M313 72L365 105 315 98 289 109Z" fill="#fff8e2"/>'+
    '<path d="M0 166Q131 142 244 164Q316 139 420 151V268H0Z" fill="#edf6ee"/>'+
    '<path d="M0 226Q99 209 181 229Q298 210 420 191V268H0Z" fill="#b9dbe6"/>'+
    '<path d="M0 245Q100 227 188 248Q307 224 420 217V268H0Z" fill="#f6fbf3"/>'+
    '<ellipse cx="225" cy="233" rx="108" ry="17" fill="#5d9bb5" opacity=".42"/>'+
    '<path d="M133 190Q118 175 128 155Q117 130 141 115Q139 87 169 81Q186 57 211 66Q240 51 260 72Q290 69 302 92Q333 102 328 130Q348 149 334 173Q344 193 319 207Q312 234 279 228Q260 249 234 237Q208 252 185 236Q161 247 148 225Q117 223 122 199Z" fill="'+dorso+'" stroke="#2e697d" stroke-width="4"/>'+
    '<path d="M139 176Q126 157 142 143Q133 123 158 114Q156 91 185 89Q197 69 222 81Q244 61 264 87Q290 83 303 105Q320 109 315 135Q334 149 318 169Q326 191 305 198Q278 211 249 203Q219 215 193 203Q171 211 159 194Z" fill="#fffdf3"/>'+
    '<path d="M155 111Q126 92 130 59Q143 71 163 74Q171 89 169 106Z M276 99Q289 78 318 68Q323 92 301 113Z" fill="#bf7c52" stroke="#744d4c" stroke-width="3"/>'+
    '<path d="M132 62Q142 77 161 79L164 91Q144 88 137 76Z M296 91L316 72 315 85 299 102Z" fill="#f5c282"/>'+
    '<path d="M167 146Q167 139 175 137Q185 138 185 148Q184 158 174 157Q168 156 167 146Z M263 141Q265 130 275 131Q283 133 282 143Q282 151 273 151Q266 150 263 141Z" fill="#273447"/>'+
    '<circle cx="177" cy="142" r="3" fill="white"/><circle cx="276" cy="136" r="3" fill="white"/>'+
    '<path d="M200 156Q218 147 239 154L226 165Q212 169 200 156Z" fill="#3b4255"/>'+
    '<path d="M194 170Q210 177 222 167Q234 176 251 168Q250 193 224 196Q200 194 194 170Z" fill="#4a3b54"/>'+
    '<path d="M212 186Q231 180 242 187Q237 198 224 199Q215 198 212 186Z" fill="#f1909e"/>'+
    '<ellipse cx="156" cy="165" rx="12" ry="7" fill="#efb2a1"/><ellipse cx="290" cy="159" rx="13" ry="7" fill="#efb2a1"/>'+
    '<path d="M99 223l22-8m-50 17 20-6m230-8 22-4m-275-24 12-4" stroke="#7ab4c7" stroke-width="3" stroke-linecap="round"/>'+
    flecks(casuale,'#fffef1',29,12,409,15,243);
}

export function fratturaPrismatica(casuale,luce){
  const scarto=casuale(-16,18);
  return '<rect width="420" height="268" fill="#217d85"/>'+
    '<path d="M0 0H420L334 133 175 229 0 268Z" fill="#66dace"/>'+
    '<path d="M0 0H420L257 157 41 211 0 160Z" fill="#b8f5de"/>'+
    '<path d="M0 5L166 96 0 142Z M246 139L420 85V151L340 197Z" fill="#15788f"/>'+
    '<path d="M0 184L189 112 420 15 420 95 218 131 0 220Z" fill="#ffebae"/>'+
    '<path d="M0 199L200 117 420 52 420 69 207 127 0 208Z" fill="#fffdf4"/>'+
    '<g transform="translate('+scarto+' 0)"><path d="M191 35L275 105 226 209 144 146Z" fill="#156f8f" stroke="#faffec" stroke-width="4"/>'+
    '<path d="M191 35L221 102 226 209 144 146Z" fill="#4cd7ba"/><path d="M191 35L221 102 275 105Z" fill="#94f0e2"/>'+
    '<path d="M221 102L254 147 226 209Z" fill="#345aa6"/><path d="M144 146L221 102 275 105M191 35L221 102 226 209" stroke="#eefff7" stroke-width="2" fill="none"/>'+
    '<path d="M221 108L420 136 420 169 229 126Z" fill="#f9f8b2" opacity=".88"/>'+
    '<path d="M211 113L388 227 364 251 216 129Z" fill="'+luce+'" opacity=".82"/></g>'+
    '<path d="M72 54l26-13-4 35Z M320 45l21-20 12 23Z M91 214l17 10-29 19Z M301 195l24 7-14 32Z" fill="#f6ffdc"/>'+
    flecks(casuale,'#fffdea',24,10,414,10,255);
}

export function cieloDiComete(casuale,sciame){
  const meteore=Array.from({length:sciame?7:1},(_,i)=>{
    const x=sciame?46+i*56+casuale(-12,10):casuale(238,291),y=sciame?casuale(94,187):casuale(143,161);
    const r=sciame?casuale(7,13):35;
    return '<g transform="translate('+x+' '+y+') rotate(34)">'+
      '<path d="M-'+r+' 0Q-'+(r*2)+' -59 0 -'+(sciame?97:220)+'Q'+(r*2)+' -42 '+r+' 0Z" fill="#ff672f" opacity=".7"/>'+
      '<path d="M-'+(r*.58)+' -5L0 -'+(sciame?68:155)+' '+(r*.63)+' 0Z" fill="#ffca55"/>'+
      '<path d="M-'+r+' 0Q0-'+(r*1.35)+' '+r+' 0Q'+r+' '+r+' 0 '+r+'Q-'+r+' '+r+' -'+r+' 0Z" fill="#ffe5a0"/>'+
      '<path d="M-'+(r*.66)+' 3L-'+(r*.27)+'-'+(r*.51)+' '+(r*.45)+'-'+(r*.34)+' '+(r*.7)+' 4 '+(r*.22)+' '+(r*.64)+' -'+(r*.31)+' '+(r*.52)+'Z" fill="#9a4438"/>'+
      '<path d="M-'+(r*.42)+' 0L0 -'+(r*.35)+' '+(r*.34)+'-'+(r*.18)+' 0 '+(r*.3)+'Z" fill="#f7ad5b"/></g>';
  }).join('');
  return '<rect width="420" height="268" fill="#7c344e"/>'+
    '<path d="M0 29Q129 6 420 41V175L0 153Z" fill="#cf6254"/>'+
    '<path d="M0 68Q137 39 420 76V191H0Z" fill="#f68d57"/>'+
    '<path d="M0 94Q162 61 420 110V208H0Z" fill="#fdb763"/>'+
    '<path d="M0 184L72 148 107 164 164 157 250 186 318 150 420 158V268H0Z" fill="#8d4a47"/>'+
    '<path d="M0 210L85 176 133 197 216 202 302 178 420 197V268H0Z" fill="#643943"/>'+
    '<path d="M0 246L75 222 128 236 183 211 227 227 309 203 420 224V268H0Z" fill="#3f3140"/>'+
    meteore+flecks(casuale,'#ffe6a3',38,10,415,30,215);
}

export function pianoInterrotto(casuale,colore){
  const verde=colore==='#a15775'?'#a481ca':'#8bd2ab';
  return '<rect width="420" height="268" fill="#515d90"/>'+
    '<path d="M0 0H420V96L0 172Z" fill="#9a80cb"/><path d="M0 47L420 17V75L0 153Z" fill="#d4abdf"/>'+
    '<path d="M0 203L420 90V268H0Z" fill="#337078"/>'+
    '<path d="M0 233L420 130M0 260L420 168M59 268L420 213" stroke="#8bcfc4" opacity=".51" stroke-width="3"/>'+
    '<path d="M0 151L123 123 182 142 261 100 420 68 289 135 259 172 189 158 111 191 0 217Z" fill="#253b68"/>'+
    '<path d="M18 185L146 140 187 152 251 127" fill="none" stroke="#f6edff" stroke-width="5"/>'+
    '<path d="M295 37L204 96 177 153 196 206 263 229 347 166 365 102Z" fill="'+verde+'" opacity=".76"/>'+
    '<path d="M295 37L227 107 207 155 223 199 263 229 347 166 365 102Z" fill="#b2ecb6"/>'+
    '<path d="M295 37L303 114 263 229 M204 96L303 114 365 102 M303 114L347 166" stroke="#fffcd9" stroke-width="3" fill="none"/>'+
    '<path d="M181 156l-33-24 3 36Z M204 190l-40 5 15 26Z M317 43l35-22-9 37Z M373 125l28-28-3 40Z" fill="#fff6cb"/>'+
    flecks(casuale,'#f9efcc',24,9,411,39,249);
}
