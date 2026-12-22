// Playable characters: blocky pixel figures, each tinted with the player's team color.
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});
  const SKIN = "#f2c28b";

  const TEAMS = [
    { main: "#3b82f6", dark: "#1e4fd0", light: "#93c5fd" }, // blue player
    { main: "#f97316", dark: "#c2410c", light: "#fdba74" }, // orange player
  ];

  // Each character is drawn facing right in "pixel" units with the feet at (0, 0).
  // The game draws them at 2x. R(x, y, w, h, color) fills one rectangle (mirrored
  // automatically when facing left). top = height of the head or hat above the feet.
  // arm = [sleeve color, hand color] for the throwing arm.
  const CHARACTERS = [
    {
      id: "kid", name: "Kid", top: 28,
      arm: (tm) => [tm.dark, SKIN],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#26314a"); R(1, -9, 4, 9, "#26314a");
        R(-5, -2, 4, 2, "#2b2b2b"); R(1, -2, 4, 2, "#2b2b2b");
        R(-6, -18, 12, 10, tm.main); R(-6, -18, 2, 10, tm.dark); R(-6, -10, 12, 2, tm.dark);
        R(-5, -27, 10, 9, SKIN);
        R(-5, -28, 10, 3, "#5b3a1e"); R(-5, -26, 3, 5, "#5b3a1e");
        R(1, -23, 2, 2, "#1b1b1b");
      },
    },
    {
      id: "robot", name: "Robot", top: 34,
      arm: () => ["#6b7280", "#374151"],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#6b7280"); R(1, -9, 4, 9, "#6b7280");
        R(-6, -2, 5, 2, "#374151"); R(1, -2, 5, 2, "#374151");
        R(-7, -19, 14, 11, "#9ca3af"); R(-7, -19, 2, 11, "#6b7280"); R(-7, -9, 14, 1, "#6b7280");
        R(0, -17, 4, 3, tm.main); R(-3, -13, 2, 2, "#4b5563"); R(1, -13, 2, 2, "#4b5563");
        R(-5, -28, 10, 9, "#cbd5e1"); R(-5, -28, 2, 9, "#94a3b8");
        R(-1, -25, 6, 3, tm.main); R(3, -25, 1, 1, "#ffffff");
        R(-1, -32, 2, 4, "#4b5563"); R(-2, -34, 4, 2, "#ef4444");
      },
    },
    {
      id: "astronaut", name: "Astronaut", top: 30,
      arm: () => ["#e5e7eb", "#9ca3af"],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#e5e7eb"); R(1, -9, 4, 9, "#e5e7eb");
        R(-5, -3, 4, 3, "#9ca3af"); R(1, -3, 4, 3, "#9ca3af");
        R(-9, -19, 3, 10, "#cbd5e1");
        R(-6, -18, 12, 10, "#f8fafc"); R(-6, -18, 2, 10, "#e2e8f0"); R(-6, -14, 12, 2, tm.main);
        R(-6, -30, 12, 12, "#f8fafc"); R(-6, -30, 2, 12, "#e2e8f0");
        R(-1, -27, 6, 6, "#1e293b"); R(0, -26, 2, 2, tm.light);
      },
    },
    {
      id: "pirate", name: "Pirate", top: 30,
      arm: () => ["#e5e7eb", SKIN],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#1f2937"); R(1, -9, 4, 9, "#1f2937");
        R(-5, -3, 4, 3, "#0f0f0f"); R(1, -3, 4, 3, "#0f0f0f");
        R(-6, -18, 12, 10, "#f8fafc"); R(-6, -16, 12, 2, tm.main); R(-6, -13, 12, 2, tm.main);
        R(-6, -10, 12, 2, "#3f2a1d"); R(0, -10, 2, 2, "#facc15");
        R(-5, -27, 10, 9, SKIN);
        R(-2, -21, 7, 3, "#1f1f1f"); R(-1, -19, 5, 2, "#1f1f1f");
        R(-5, -30, 10, 3, tm.main); R(-7, -29, 2, 3, tm.dark);
        R(-5, -25, 10, 1, "#111111"); R(1, -25, 3, 3, "#111111");
      },
    },
    {
      id: "wizard", name: "Wizard", top: 41,
      arm: (tm) => [tm.dark, SKIN],
      draw(R, tm) {
        R(-4, -2, 3, 2, "#3f2a1d"); R(2, -2, 3, 2, "#3f2a1d");
        R(-7, -18, 14, 16, tm.main); R(-7, -18, 2, 16, tm.dark); R(-7, -4, 14, 2, tm.dark);
        R(-5, -27, 10, 9, SKIN);
        R(1, -24, 2, 2, "#1b1b1b");
        R(-2, -21, 8, 3, "#f1f5f9"); R(-1, -18, 6, 4, "#f1f5f9"); R(0, -14, 4, 3, "#f1f5f9"); R(1, -11, 2, 2, "#f1f5f9");
        R(-7, -29, 14, 2, tm.dark); R(-5, -32, 10, 3, tm.dark); R(-4, -35, 8, 3, tm.dark);
        R(-3, -38, 6, 3, tm.dark); R(-2, -40, 4, 2, tm.dark); R(-1, -41, 3, 1, tm.dark);
        R(-1, -34, 2, 2, "#facc15");
      },
    },
    {
      id: "princess", name: "Princess", top: 34,
      arm: (tm) => [tm.main, SKIN],
      draw(R, tm) {
        R(-4, -3, 3, 3, "#f472b6"); R(1, -3, 3, 3, "#f472b6");
        R(-7, -12, 14, 10, tm.main); R(-7, -12, 2, 10, tm.dark); R(-7, -4, 14, 2, tm.light);
        R(-5, -18, 10, 6, tm.main); R(-5, -18, 2, 6, tm.dark);
        R(-7, -28, 5, 14, "#facc15");
        R(-5, -27, 10, 9, SKIN);
        R(-5, -29, 10, 3, "#facc15"); R(-5, -27, 3, 3, "#facc15");
        R(1, -23, 2, 2, "#1b1b1b"); R(3, -21, 2, 1, "#f9a8d4");
        R(-4, -31, 8, 2, "#fbbf24"); R(-4, -33, 2, 2, "#fbbf24"); R(-1, -34, 2, 3, "#fbbf24");
        R(2, -33, 2, 2, "#fbbf24"); R(-1, -31, 2, 1, "#ef4444");
      },
    },
    {
      id: "hero", name: "Super Hero", top: 29,
      arm: (tm) => [tm.main, "#1f2937"],
      draw(R, tm) {
        R(-10, -19, 5, 15, tm.dark); R(-11, -8, 3, 4, tm.dark);
        R(-5, -9, 4, 9, tm.main); R(1, -9, 4, 9, tm.main);
        R(-5, -4, 4, 4, "#1f2937"); R(1, -4, 4, 4, "#1f2937");
        R(-6, -18, 12, 10, tm.main); R(-6, -18, 2, 10, tm.dark);
        R(-1, -16, 4, 3, "#facc15"); R(-6, -10, 12, 2, "#facc15");
        R(-9, -27, 3, 8, "#3b2416");
        R(-5, -27, 10, 9, SKIN);
        R(-5, -29, 10, 3, "#3b2416"); R(-5, -27, 3, 4, "#3b2416");
        R(-1, -25, 7, 3, "#111827"); R(2, -24, 2, 1, "#ffffff");
        R(3, -21, 2, 1, "#e11d48");
      },
    },
    {
      id: "dino", name: "Dino Suit", top: 32,
      arm: () => ["#4ade80", "#16a34a"],
      draw(R, tm) {
        const G = "#4ade80";
        const D = "#16a34a";
        R(-12, -9, 3, 3, G); R(-10, -11, 4, 5, G);
        R(-5, -9, 4, 9, G); R(1, -9, 4, 9, G);
        R(-6, -2, 5, 2, D); R(1, -2, 5, 2, D);
        R(-6, -18, 12, 10, G); R(-6, -18, 2, 10, D); R(-1, -17, 5, 8, "#bbf7d0");
        R(-6, -29, 12, 11, G); R(-6, -29, 2, 11, D);
        R(-1, -25, 6, 6, SKIN); R(2, -23, 2, 2, "#1b1b1b");
        R(-1, -26, 1, 1, "#ffffff"); R(1, -26, 1, 1, "#ffffff"); R(3, -26, 1, 1, "#ffffff");
        R(-8, -27, 2, 2, tm.main); R(-8, -23, 2, 2, tm.main); R(-8, -19, 2, 2, tm.main);
        R(-8, -15, 2, 2, tm.main); R(-4, -31, 2, 2, tm.main); R(-1, -31, 2, 2, tm.main);
      },
    },
    {
      id: "chicken", name: "Chicken", top: 32,
      arm: () => ["#f8fafc", "#e2e8f0"],
      draw(R, tm) {
        const Wt = "#f8fafc";
        const S = "#e2e8f0";
        R(-3, -8, 2, 8, "#f59e0b"); R(2, -8, 2, 8, "#f59e0b");
        R(-4, -1, 4, 1, "#f59e0b"); R(2, -1, 4, 1, "#f59e0b");
        R(-10, -19, 4, 5, Wt); R(-9, -21, 2, 2, Wt);
        R(-6, -19, 12, 11, Wt); R(-6, -19, 2, 11, S); R(-6, -9, 12, 1, S);
        R(-5, -28, 10, 9, Wt); R(-5, -28, 2, 9, S);
        R(-2, -31, 2, 3, "#ef4444"); R(0, -32, 2, 4, "#ef4444"); R(2, -31, 2, 3, "#ef4444");
        R(5, -24, 3, 2, "#f59e0b"); R(4, -22, 2, 2, "#ef4444");
        R(1, -25, 2, 2, "#1b1b1b");
        R(-3, -19, 6, 2, tm.main); R(-1, -19, 2, 2, tm.dark);
      },
    },
  ];

  // Speech-bubble lines, by character and kind of moment:
  //   hurt, taunt (the other player missed), fall, self (hit themselves), win, lose,
  //   god (a hit did nothing in god mode), fart (the cow), jail (locked up), free (let out).
  // Keep them under about 28 letters, and joke about the situation, never the player.
  const LINES = {
    kid: {
      hurt: ["Ow!", "Mooom!", "Not fair!", "I'm telling!", "That was my good shirt!", "Time out! TIME OUT!", "Do-over!"],
      taunt: ["Ha! Missed!", "Nope!", "Too slow!", "My turn, my turn!", "Were you even trying?", "Nice try, sky-thrower!"],
      fall: ["Wheee! Wait, no!", "Whoooa!", "Again! Again!"],
      self: ["I meant to do that.", "Nobody saw that.", "Oops. Homework did it."],
      win: ["Easy peasy!", "Woo-hoo!", "Ice cream for everyone!", "Can I stay up late now?"],
      lose: ["Best of three?", "My controller broke!", "One more! Pleeease!"],
      god: ["Can't hurt me, I'm on base!", "Infinity shield!", "Tickles!", "I ate my vegetables!", "No tag-backs!", "Mom says I'm invincible!"],
      fart: ["EWWWW!", "It wasn't me!", "Hahaha! It FARTED!", "Who fed it beans?", "Smells like gym class!"],
      jail: ["I want my mommy!", "Is this a time-out?", "But I have homework!", "Do I get a snack in here?"],
      free: ["Recess!", "I was good the whole time!", "Free! Can I have a snack?"],
    },
    robot: {
      hurt: ["OUCH. ERROR.", "DOES NOT COMPUTE", "PAIN.EXE HAS STARTED", "WARRANTY VOID.", "WHO THREW THAT. RUDE.", "LOW ON HUGS."],
      taunt: ["MISS DETECTED.", "BEEP BOOP. HA.", "AIM: 404 NOT FOUND", "LAUGH.EXE. HA. HA.", "CALCULATING... NOPE."],
      fall: ["WHEEE.EXE", "FLOOR NOT FOUND.", "GRAVITY UPDATE. BAD."],
      self: ["USER ERROR. I AM USER.", "I BLAME THE WI-FI.", "UNDO. UNDO. UNDO."],
      win: ["VICTORY.EXE", "HAPPY DANCE LOADING...", "ROBOTS 1. ROCKS 0."],
      lose: ["POWERING DOWN...", "HAVE YOU TRIED A REMATCH?", "NEEDS NEW BATTERIES."],
      god: ["DAMAGE: 0. SASS: 100.", "FIREWALL: ON.", "THAT TICKLED MY BOLTS.", "CHEAT CODE ACCEPTED.", "OUCH NOT INSTALLED."],
      fart: ["GAS LEAK DETECTED!", "DELETING NOSE...", "SMELL SENSOR: BROKEN", "COW NEEDS AN UPDATE.", "WHY DO I HAVE A NOSE."],
      jail: ["ESCAPE KEY NOT WORKING.", "ROBOT IN A BOX. AGAIN.", "I AM IN SLEEP MODE.", "BEEP. BOOP. OOPS."],
      free: ["UNLOCKED!", "REBOOT COMPLETE.", "FREEDOM.EXE"],
    },
    astronaut: {
      hurt: ["Houston, ouch!", "Oof!", "Meteor! METEOR!", "That dented my helmet!", "We have a problem!", "My space snacks!"],
      taunt: ["Missed by a light-year!", "Not even close!", "Try aiming at this planet!", "Lost in space!", "That one's in orbit now."],
      fall: ["One small step... AAAH!", "Gravity! I forgot!", "Bad landing!"],
      self: ["Houston, I did a dumb.", "Wrong button!", "That wasn't on the checklist."],
      win: ["One giant win!", "Mission complete!", "To the moon! Again!"],
      lose: ["Abort! Abort!", "Send a rescue rocket.", "Back to space camp."],
      god: ["Shields at 1,000 percent!", "Space suit: undefeated.", "I've hit bigger space dust.", "Was that a tiny comet?", "Nothing hurts in space!"],
      fart: ["Closing my helmet!", "Houston, we have a stink!", "Out of clean air!", "That cow has liftoff!", "I can smell it in here!"],
      jail: ["Smallest rocket ever.", "Houston, call a lawyer!", "I trained for tiny rooms.", "Where's the launch button?"],
      free: ["We have liftoff!", "Finally, some space!", "Hatch open!"],
    },
    pirate: {
      hurt: ["Arrr!", "Shiver me timbers!", "Me good leg!", "Ye scallywag!", "Me hat! Not me hat!", "That be mutiny!"],
      taunt: ["Ye missed, matey!", "Arrr, nope!", "Me parrot aims better!", "Ye hit nothin' but fish!", "Two eye patches, have ye?"],
      fall: ["Man overboard!", "Abandon ship!", "Arrr-AAAH!"],
      self: ["Blimey...", "I walked me own plank.", "Blame the parrot."],
      win: ["Yo ho ho!", "The treasure be mine!", "Pizza for the whole crew!"],
      lose: ["Down with the ship...", "Me mum'll hear of this.", "Rematch, ye rascal!"],
      god: ["Yer cannon be a pillow!", "Unsinkable, I be!", "Arrr, that tickled!", "Ghost pirates feel nothin'!", "Is that all, landlubber?"],
      fart: ["That be fouler than me socks!", "Thar she blows!", "Poop deck! POOP DECK!", "Hold yer noses, crew!", "Even the fish be fleein'!"],
      jail: ["I've been in worse brigs.", "Parrot, fetch the keys!", "I be innocent! Mostly.", "Do I get one phone gull?"],
      free: ["Freedom, me hearties!", "The parrot did it!", "Back to the seven seas!"],
    },
    wizard: {
      hurt: ["My beard!", "Ouch, my hat!", "You'll be a toad for that!", "I just ironed this robe!", "Curses! Real ones!", "My wand arm!"],
      taunt: ["Ha! Magic shield!", "Missed me!", "I foresaw that. Badly aimed.", "Poof! Not there!", "Is your aim cursed?"],
      fall: ["Floatius! FLOATIUS!", "I forgot my broom!", "Whoooosh!"],
      self: ["Wrong spell.", "I read it upside down.", "The wand slipped."],
      win: ["Abraca-WIN!", "Magic beats rocks!", "Behold! Me!"],
      lose: ["I'm out of magic beans.", "Back to wizard school.", "I'll undo this. Somehow."],
      god: ["Bubble of No-Ouch!", "Your rock is now a hug.", "Too magic to hurt!", "I'm 900. Try harder.", "Spell of Nope!"],
      fart: ["What foul magic is this?!", "Vanish, stench! VANISH!", "My potions smell better!", "It's in my beard! MY BEARD!", "Who cast Stinkus Maximus?"],
      jail: ["I forgot the door spell!", "Unlockius? Please-ius?", "My wand is out there!", "This cage is not enchanted."],
      free: ["Ta-daaa!", "I meant to wait.", "Poof! Out!"],
    },
    princess: {
      hurt: ["How rude!", "My crown!", "Guards! GUARDS!", "Not the dress!", "I shall write a letter!", "That's a royal ouch!"],
      taunt: ["Missed, peasant!", "Hmph!", "My pony aims better!", "Try again. With style.", "I didn't even blink."],
      fall: ["This is not a royal way down!", "My shoes!", "Catch me, somebody!"],
      self: ["We shall not speak of this.", "That was the other princess.", "Oopsie-crown."],
      win: ["Bow down!", "Cake for everyone!", "I rule. Literally."],
      lose: ["I demand a rematch!", "Fine. Keep the castle.", "The crown was heavy anyway."],
      god: ["The crown is bulletproof.", "You may not hurt me.", "Did a butterfly land on me?", "Royal decree: no ouch!", "Request denied."],
      fart: ["Fetch my fanciest perfume!", "That cow is banished!", "A lady did NOT do that!", "I'm fainting! Dramatically!", "Open every window!"],
      jail: ["Is there a nicer dungeon?", "I ordered a tower!", "Where is my dragon?", "This cage needs curtains."],
      free: ["About time!", "One star. Lumpy bench.", "I saved myself, thanks."],
    },
    hero: {
      hurt: ["Not today!", "Oof!", "My cape!", "Right in the logo!", "Villain!", "I felt that in my sidekick!"],
      taunt: ["Too slow!", "Super dodge!", "My cape is laughing!", "Saved by great hair!", "Evil can't aim!"],
      fall: ["I can fly! I can't fly!", "Up, up and... down!", "Cape, do something!"],
      self: ["I'm my own worst enemy.", "Super oops.", "Cut! Take two!"],
      win: ["Justice!", "Another day saved!", "Autographs later!"],
      lose: ["To be continued...", "Wait for the sequel!", "My one weakness: losing."],
      god: ["I'm the hero of this one!", "Abs of steel. All of me.", "Bounced off my cape!", "My power: being fine.", "Did you say something?"],
      fart: ["My super nose! WHY?!", "Curse you, Captain Cow!", "A stench of pure evil!", "Cape over nose! Cape on!", "Now THAT'S a superpower."],
      jail: ["I put bad guys in here!", "Wrong person! Check the cape!", "Sidekick? Anybody?", "Bars. My other weakness."],
      free: ["The hero returns!", "Now where was I? Justice.", "Did you miss me?"],
    },
    dino: {
      hurt: ["RAWR!?", "Ow ow ow!", "My tail!", "Watch the zipper!", "Not another meteor!", "RAWR means OW!"],
      taunt: ["RAWR! Missed!", "Ha!", "Tiny arms, big dodge!", "Rawr means nope!", "65 million years of dodging!"],
      fall: ["RAWR-AAAH!", "Dinos can't fly!", "Extinct agaaain!"],
      self: ["My arms are too short!", "Rawr-ps.", "I can't see in this thing!"],
      win: ["RAAAAWR!", "Top of the food chain!", "Dino nuggets for all!"],
      lose: ["So THAT'S what happened.", "Extinct. Again.", "sad rawr..."],
      god: ["Thick dino skin!", "Rawr means that tickled!", "Meteor-proof this time!", "Bounced off my belly!", "Can't zip through THIS!"],
      fart: ["It's INSIDE the suit!", "RAWR means PEE-YEW!", "Is this the extinction?", "Unzip me! UNZIP ME!", "Prehistoric stink!"],
      jail: ["Is this a museum?", "Do not feed the dino.", "Arms too short to pick locks!", "Sad zoo noises."],
      free: ["The dino is loose!", "RAWR means bye, jail!", "Everybody run!"],
    },
    chicken: {
      hurt: ["BAWK!", "BAWK BAWK!?", "My tail feathers!", "I'm not a nugget!", "Fowl play!", "You ruffled me!"],
      taunt: ["Bawk bawk, missed!", "Cluck!", "Who's the chicken now?", "Winging it, are you?", "Egg-stremely bad aim!"],
      fall: ["BAAAWK!", "These wings are fake!", "Flap! FLAP!"],
      self: ["Bawk...?", "I laid an egg there.", "Egg on my face."],
      win: ["Winner winner!", "I rule the roost!", "Bawk-tory!"],
      lose: ["bawk...", "I'm going back to bed.", "I blame the rooster."],
      god: ["Hard-boiled, baby!", "Feathers of steel!", "Cluck, cluck, no ouch!", "I'm un-peckable!", "This egg won't crack!"],
      fart: ["BAWK! What died?!", "Worse than rotten eggs!", "And they say I stink!", "Not on my farm!", "Fowl! FOUL!"],
      jail: ["Back in the coop!", "I'm free-range! FREE-RANGE!", "I'm no jailbird! Well...", "Bawk to the slammer."],
      free: ["Free-range again!", "I flew the coop!", "Bawk in business!"],
    },
  };

  // The gingerbread man (a super weapon, not a player): arrive, smack (every turn), roam (while
  // the other player is aiming), boom (something blew up near him), win and lose.
  LINES.ginger = {
    arrive: ["Fresh out of the oven!", "Guess who's baked!", "Ding! I'm done!"],
    smack: ["Snack attack!", "One tough cookie!", "Slapped by a snack!", "That's my gingersnap!", "Icing on the ouch!", "Smack! No milk needed!",
      "Too fast for you!", "You've been battered!", "Hee hee! Crumbs on you!", "Extra spicy!", "Who's dunking who now?", "Bonk! Love, dessert.", "That was the sweet one!", "Freshly smacked!"],
    roam: ["Can't dunk me!", "La la la, not a scratch!", "Take your time. I'm crunchy.", "Look at my buttons!", "Aim faster! I'm going stale!", "I can do this all match!", "Cookie dance! Cookie dance!", "Psst! I'm behind you! Kidding!"],
    boom: ["Ha! Missed a crumb!", "Now I'm toasted!", "Warmer than my oven!", "I bounce, I don't crumble!"],
    win: ["That's how we roll out!", "Sweet, sweet victory!"],
    lose: ["Aw, crumbs.", "I need milk."],
  };

  // Used when a character has no lines of their own for a moment.
  const DEFAULT_LINES = {
    hurt: ["Ouch!", "Hey!", "Ow!"],
    taunt: ["Ha! Missed!", "Nope!"],
    fall: ["Whoa!", "Aaah!"],
    self: ["Oops!", "Whoops..."],
    win: ["Yes!", "I win!"],
    lose: ["Noooo!", "Rematch!"],
    god: ["Didn't feel a thing!", "Nice try!"],
    fart: ["Pee-yew!", "What IS that smell?"],
    jail: ["Hey! Let me out!", "I'm innocent!"],
    free: ["Free at last!", "Finally!"],
  };

  // A line for a character and a kind of moment. Works through all of them in random
  // order before any comes back.
  const bags = {};
  function characterLine(id, kind) {
    const own = LINES[id] || LINES[getCharacter(id).id];
    const list = own[kind] || DEFAULT_LINES[kind] || ["..."];
    const key = `${id}|${kind}`;
    const bag = bags[key] || (bags[key] = { left: [], last: "" });
    if (!bag.left.length) bag.left = list.slice();
    let i = Math.floor(Math.random() * bag.left.length);
    if (bag.left[i] === bag.last && bag.left.length > 1) i = (i + 1) % bag.left.length;
    bag.last = bag.left.splice(i, 1)[0];
    return bag.last;
  }

  function getCharacter(id) {
    return CHARACTERS.find((ch) => ch.id === id) || CHARACTERS[0];
  }

  // Draws a character with its feet at the current origin (call inside a scaled context).
  // face: 1 = right, -1 = left. angle: arm direction in degrees (0 = right, 90 = up).
  function drawCharacter(c, id, team, face, angle, flash) {
    const ch = getCharacter(id);
    const tm = TEAMS[team];
    const R = (x, y, w, h, col) => {
      c.fillStyle = flash ? "#ffffff" : col;
      c.fillRect(face > 0 ? x : -x - w, y, w, h);
    };
    ch.draw(R, tm);
    const [sleeve, hand] = ch.arm(tm);
    c.save();
    c.translate(0, -15);
    c.rotate((-angle * Math.PI) / 180);
    c.fillStyle = flash ? "#ffffff" : sleeve;
    c.fillRect(0, -1.5, 8, 3);
    c.fillStyle = flash ? "#ffffff" : hand;
    c.fillRect(7, -1.5, 3, 3);
    c.restore();
  }

  // Picture of a character for the character select screen (data: URL).
  function characterPreview(id, team, scale = 3) {
    const cv = document.createElement("canvas");
    cv.width = 28 * scale;
    cv.height = 46 * scale;
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.translate(15 * scale, 44 * scale);
    c.scale(scale, scale);
    drawCharacter(c, id, team, 1, 35, false);
    return cv.toDataURL();
  }

  Object.assign(L, { TEAMS, CHARACTERS, LINES, getCharacter, characterLine, drawCharacter, characterPreview });
})();
