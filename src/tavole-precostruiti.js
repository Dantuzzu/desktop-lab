// Le tavole originali rappresentano soggetti fantasy associati alle carte del catalogo.
const tavole=new Map([
  ['69bc5bc6d308c64675ca86b6',20], // Blazing Scorcher
  ['69bc5bc6d308c64675ca86b7',28], // Brazen Buccaneer
  ['69bc5bc6d308c64675ca86b8',22], // Chemtech Enforcer
  ['69bc5bc6d308c64675ca86bb',23], // Flame Chompers
  ['69bc5bc6d308c64675ca86bc',54], // Fury Rune
  ['69bc5bc7d308c64675ca86be',6], // Get Excited!
  ['69bc5bc7d308c64675ca86c1',17], // Magma Wurm
  ['69bc5bc7d308c64675ca86c9',20], // Raging Soul
  ['69bc5bc7d308c64675ca86ce',34], // Void Seeker
  ['69bc5bc8d308c64675ca86d5',6], // Jinx - Demolitionist
  ['69bc5bc8d308c64675ca86dc',26], // Vi - Destructive
  ['69bc5bcfd308c64675ca876c',29], // Cemetery Attendant
  ['69bc5bd0d308c64675ca876d',59], // Chaos Rune
  ['69bc5bd0d308c64675ca8770',39], // Fight or Flight
  ['69bc5bd0d308c64675ca8771',39], // Gust
  ['69bc5bd0d308c64675ca877a',19], // Undercover Agent
  ['69bc5bd0d308c64675ca877c',41], // Fading Memories
  ['69bc5bd0d308c64675ca877e',52], // Scrapheap
  ['69bc5bd1d308c64675ca8781',27], // Traveling Merchant
  ['69bc5bd1d308c64675ca878c',15], // Rhasa the Sunderer
  ['69bc5bd4d308c64675ca87cc',6], // Jinx - Loose Cannon
  ['69bc5bd6d308c64675ca87ea',62], // Reaver's Row
  ['69bc5bd6d308c64675ca87ee',60], // Targon's Peak
  ['69bc5bd7d308c64675ca87f7',52], // Zaun Warrens
  ['69bc5bcbd308c64675ca8712',41], // Consult the Past
  ['69bc5bcbd308c64675ca8713',18], // Eager Apprentice
  ['69bc5bcbd308c64675ca8715',24], // Jeweled Colossus
  ['69bc5bcbd308c64675ca8718',57], // Mind Rune
  ['69bc5bcbd308c64675ca871a',48], // Orb of Regret
  ['69bc5bcbd308c64675ca871d',45], // Smoke Screen
  ['69bc5bccd308c64675ca871e',44], // Sprite Call
  ['69bc5bccd308c64675ca871f',34], // Stupefy
  ['69bc5bccd308c64675ca8725',50], // Mushroom Pouch
  ['69bc5bccd308c64675ca8727',18], // Ravenbloom Student
  ['69bc5bccd308c64675ca872f',7], // Heimerdinger - Inventor
  ['69bc5bcdd308c64675ca8736',8], // Viktor - Innovator
  ['69bc5bcdd308c64675ca8737',29], // Wraith of Echoes
  ['69bc5bd2d308c64675ca879a',36], // Back to Back
  ['69bc5bd2d308c64675ca879c',27], // Cruel Patron
  ['69bc5bd2d308c64675ca879d',42], // Cull the Weak
  ['69bc5bd2d308c64675ca87a1',51], // Hidden Blade
  ['69bc5bd2d308c64675ca87a2',56], // Order Rune
  ['69bc5bd2d308c64675ca87a5',14], // Soaring Scout
  ['69bc5bd3d308c64675ca87ab',30], // Noxian Drummer
  ['69bc5bd3d308c64675ca87b6',30], // Grand Strategem
  ['69bc5bd5d308c64675ca87da',7], // Viktor - Herald of the Arcane
  ['69bc5bd5d308c64675ca87e0',53], // Altar to Unity
  ['69bc5bd6d308c64675ca87f2',63], // The Grand Plaza
  ['69bc5bd6d308c64675ca87f3',62], // Trifarian War Camp
  ['69bc5bc6d308c64675ca86ba',46], // Disintegrate
  ['69bc5bc7d308c64675ca86c3',16], // Pouty Poro
  ['69bc5bd0d308c64675ca8772',15], // Morbid Return
  ['69bc5bd0d308c64675ca8773',16], // Mystic Poro
  ['69bc5bd0d308c64675ca8776',14], // Sai Scout
  ['69bc5bd0d308c64675ca8778',19], // Sneaky Deckhand
  ['69bc5bd1d308c64675ca8787',26], // Maddened Marauder
  ['69bc5bd7d308c64675ca87f5',61], // Void Gate
  ['69bc5bd8d308c64675ca8816',9], // Annie - Fiery
  ['69bc5bd8d308c64675ca8817',38], // Firestorm
  ['69bc5bd8d308c64675ca8818',38], // Incinerate
  ['69bc5bd9d308c64675ca881f',10], // Annie - Stubborn
  ['69bc5bd9d308c64675ca8820',43], // Flash
  ['69bc5bd9d308c64675ca8826',10], // Annie - Dark Child (Starter)
  ['69bc5bd9d308c64675ca8827',31], // Tibbers
  ['69bc5bcdd308c64675ca8740',58], // Body Rune
  ['69bc5bcdd308c64675ca8744',11], // Confront
  ['69bc5bced308c64675ca8745',28], // Crackshot Corsair
  ['69bc5bced308c64675ca8746',17], // Dune Drake
  ['69bc5bced308c64675ca8747',28], // First Mate
  ['69bc5bd2d308c64675ca879e',16], // Daring Poro
  ['69bc5bd2d308c64675ca879f',8], // Faithful Manufactor
  ['69bc5bd2d308c64675ca87a4',28], // Petty Officer
  ['69bc5bd3d308c64675ca87a8',0], // Vanguard Sergeant
  ['69bc5bd9d308c64675ca881c',11], // Garen - Rugged
  ['69bc5bd9d308c64675ca8822',0], // Garen - Commander
  ['69bc5bd9d308c64675ca8824',12], // Recruit the Vanguard
  ['69bc5bd9d308c64675ca8825',12], // Vanguard Attendant
  ['69bc5bd9d308c64675ca882c',1], // Garen - Might of Demacia (Starter)
  ['69bc5bd9d308c64675ca882d',0], // Decisive Strike
  ['69bc5bcbd308c64675ca8714',32], // Falling Comet
  ['69bc5bcbd308c64675ca8716',18], // Lecturing Yordle
  ['69bc5bcbd308c64675ca8717',23], // Mega-Mech
  ['69bc5bccd308c64675ca8729',47], // Singularity
  ['69bc5bd6d308c64675ca87ed',60], // Startipped Peak
  ['69bc5bd8d308c64675ca881b',4], // Lux - Illuminated
  ['69bc5bd9d308c64675ca8821',5], // Blast of Power
  ['69bc5bd9d308c64675ca8823',5], // Lux - Crownguard
  ['69bc5bd9d308c64675ca882a',4], // Lux - Lady of Luminosity (Starter)
  ['69bc5bd9d308c64675ca882b',33], // Final Spark
  ['69bc5bc9d308c64675ca86e4',55], // Calm Rune
  ['69bc5bc9d308c64675ca86e9',2], // En Garde
  ['69bc5bc9d308c64675ca86eb',35], // Meditation
  ['69bc5bc9d308c64675ca86ec',21], // Playful Phantom
  ['69bc5bc9d308c64675ca86ef',16], // Stalwart Poro
  ['69bc5bc9d308c64675ca86f2',25], // Wielder of Water
  ['69bc5bcdd308c64675ca8742',40], // Cannon Barrage
  ['69bc5bced308c64675ca8749',14], // Mobilize
  ['69bc5bced308c64675ca874c',13], // Stormclaw Ursine
  ['69bc5bced308c64675ca8751',13], // Mountain Drake
  ['69bc5bd6d308c64675ca87e4',60], // Fortified Position
  ['69bc5bd8d308c64675ca8819',3], // Master Yi - Meditative
  ['69bc5bd8d308c64675ca881a',25], // Zephyr Sage
  ['69bc5bd9d308c64675ca881d',36], // Gentlemen's Duel
  ['69bc5bd9d308c64675ca881e',2], // Master Yi - Honed
  ['69bc5bd9d308c64675ca8828',3], // Master Yi - Wuju Bladesman (Starter)
  ['69bc5bd9d308c64675ca8829',37], // Highlander
  ['69bc5bd8d308c64675ca8815',21], // Sprite
  ['69bc5bd8d308c64675ca8814',22], // Recruit
  ['69bc5bd8d308c64675ca8813',22], // Recruit
  ['69bc5bd8d308c64675ca8812',22], // Recruit
]);

const atlanti=['frontiera','incontri','magie','reliquie'];

export function tavolaPrecostruita(id){
  const indice=tavole.get(id);
  if(indice===undefined)return null;
  const riquadro=indice%16;
  const x=riquadro%4*25+.45,y=Math.floor(riquadro/4)*25+.45;
  return {file:'/src/grafica/'+atlanti[Math.floor(indice/16)]+'.jpg',
    riquadro:'xywh('+x+'% '+y+'% 24.1% 24.1%)'};
}
