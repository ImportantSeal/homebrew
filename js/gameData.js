import { ACTION_CODES, EFFECT_TYPES } from './logic/actionEffectRegistry.js';

const makePlainCard = (id, name, spec = {}) => Object.freeze({
  id,
  type: "plain",
  name,
  ...spec
});

const makeDrinkOutcome = (amount, who = "You") => {
  if (typeof amount === "number") return { who, kind: "drink", amount };
  const kind = amount === "Shot+Shotgun" ? "shot_combo" : amount.toLowerCase();
  return { who, kind };
};

const makeDrinkCard = (id, name, amount, scope = "self") =>
  makePlainCard(id, name, {
    drink: { scope, amount },
    outcomes: [makeDrinkOutcome(amount, scope === "all" ? "Everyone" : "You")]
  });

const makeGiveCard = (id, name, amount) =>
  makePlainCard(id, name, {
    give: { amount },
    outcomes: [{ who: "You", kind: "give", amount }]
  });

const makeMixCard = (id, name, drinkAmount, giveAmount) =>
  makePlainCard(id, name, {
    drink: { scope: "self", amount: drinkAmount },
    give: { amount: giveAmount },
    outcomes: [makeDrinkOutcome(drinkAmount), { who: "You", kind: "give", amount: giveAmount }]
  });

const makePenaltyCallCard = (id, name, penaltyCall) =>
  makePlainCard(id, name, {
    penaltyCall,
    setup: penaltyCall === "group"
      ? "Each player draws a card from the Penalty Deck."
      : "Draw a card from the Penalty Deck."
  });

const makePenaltyCard = (id, name, amount) => Object.freeze({
  id,
  type: "penalty",
  name,
  drink: { amount },
  outcomes: [makeDrinkOutcome(amount)]
});

export const truthOrPenalty = {
  name: "Truth or Penalty",
  instruction: "Ask any player: 'Truth or Penalty?' If they refuse to answer a truth question, they draw a Penalty card."
};

export const miniKing = {
  name: "Mini King",
  instruction: "Everyone adds 1 to the King's Cup. You drink the King's Cup."
};

export const gameData = {
  // Sosiaaliset ja Challenge-kortit
  socialCards: [
    {
      name: "Challenge",
      subcategories: [
        { name: "Dare", instruction: "Pick a target and give them a dare. The target does it or drinks 3." },
        truthOrPenalty,
        { name: "Compliment", instruction: "Everyone compliments you. Choose the worst compliment. The player who gave it drinks 3." },
        { name: "Would You Rather", instruction: "Ask a target a 'Would You Rather' question. The other players guess the target's answer first. Wrong guessers drink 1." },
        { name: "Rock, Paper, Scissors", instruction: "Play Rock, Paper, Scissors against another player. The loser drinks 3." },
        { name: "This or That", instruction: "Pick two options and ask a target to choose immediately. If the target hesitates, the target drinks 2." },
        { name: "Most Likely To", instruction: "Say 'Most likely to...'. Count to 3 and point; the most-voted player drinks 1." },
        { name: "Staring Contest", instruction: "Pick an opponent. First to blink: Shot." },
        { name: "Hot Take", instruction: "Share one hot take. Vote: if the majority disagrees, drink 2; otherwise give 2." },
        { name: "Riddle Me", instruction: "Ask a riddle. First correct solver gives 2. If nobody solves it, you drink 2." },
        { name: "Guess the Number", instruction: "Hold 1–5 fingers behind your back. The closest guesser gives 1. An exact guesser gives 2." },
        { name: "No Hands", instruction: "Shot without using your hands." },
        { name: "Biggest Red Flag", instruction: "Share one big red flag in relationships." },
        { name: "Biggest Green Flag", instruction: "Share one big green flag in relationships." },
        { name: "Red Flag Redemption", instruction: "Name one red flag you used to have but fixed. If you cannot name one, drink 2." },
        { name: "Instant Ick", instruction: "Name one tiny instant ick." },
        { name: "Five-Year Forecast", instruction: "Give your prediction for your life five years from now." },
        { name: "Learned the Hard Way", instruction: "Share one thing you learned the hard way." },
        { name: "Stupid Purchase", instruction: "Share the dumbest thing you've spent money on." },
        { name: "Biggest Fear", instruction: "Share one thing you're most afraid of." },
        { name: "Advice to Younger Self", instruction: "Give one piece of advice to your younger self." },
        { name: "Self Roast", instruction: "Roast yourself in one sentence." },
        { name: "Common Misconception", instruction: "Share one thing most people get wrong about you." },
        { name: "Annoying Trait", instruction: "Name one trait of yours that annoys other people." },
        { name: "Unreasonable Pet Peeve", instruction: "Name one everyday thing you irrationally hate." },
        { name: "5-Second Flex", instruction: "Name 3 things in a category in 5 seconds. Fail = drink 2." },
        { name: "Reverse Compliment", instruction: "Compliment your left neighbor. Your left neighbor chooses who drinks 2: you or the left neighbor." },
        { name: "One Breath Story", instruction: "Tell a short story in one breath. If you pause for air, drink 2." },
        { name: "Instant Nickname", instruction: "Give one player a nickname. If the group votes it weak, you drink 2." },
        { name: "Two-Line Pitch", instruction: "Pitch yourself in exactly 2 sentences. If the majority says 'meh', drink 2." },
        {
          name: "Drinks Taken Guess",
          instruction: "Guess your own Drinks taken from Stats. If your guess is exact, give 3. If your guess is wrong, drink 2.",
          leaderboardTopic: "player_drinks_taken"
        },
        {
          name: "Give Count Guess",
          instruction: "Guess how many drinks you have given so far. If your guess is exact, give your guessed amount (max 10). If your guess is wrong, drink your guessed amount (max 10).",
          leaderboardTopic: "player_drinks_given"
        },
        { name: "First Thought", instruction: "Your right neighbor gives one random word. Say your first thought instantly. If you freeze for over 3 seconds, drink 1." },
        { name: "No Filter", instruction: "Say out loud the first thing that comes to mind. If you hesitate, drink 2." },
        { name: "Dating Resume", instruction: "Give a 15-second dating pitch for yourself." },
        { name: "Real or Fake Opinion", instruction: "State one opinion. Everyone guesses whether you truly mean it. Anyone who guesses wrong drinks 1. You drink 1 for each player who guessed correctly." },
        { name: "Unnecessary Skill", instruction: "Share one useless skill. If the majority thinks it's actually useful, drink 2." },
        { name: "Deal or Steal", instruction: "Pick a target. You and the target secretly choose either 'Deal' or 'Steal' and reveal at the same time. If both choose Deal, both give 1. If one chooses Steal and the other chooses Deal, the player who chose Steal gives 3. If both choose Steal, both drink 2." },
        { name: "Borrowed Talent", instruction: "Pick a player and name one of their skills you would borrow." },
        {
          name: "Order for Me",
          instruction: "Pick a target and name a bar or restaurant. Guess what the target would order there. If the target agrees, you give 3. Otherwise, you drink 2."
        },
        {
          name: "Price Tag",
          instruction: "Pick a target and a weird task. Guess the lowest amount of money the target would do it for. If the target says you're close, you give 3. Otherwise, you drink 2."
        },
        {
          name: "Inside Knowledge",
          setup: [
            "Pick a target and name something you think you know about them, like their go-to karaoke song. Keep your answer secret.",
            "Each other player except the target gets one guess.",
            "Reveal your answer. The target confirms whether it's true."
          ],
          outcomes: [
            { condition: "Your answer is wrong", who: "You", kind: "shot" },
            { condition: "You're right and a guesser got it too", who: "You", kind: "drink", amount: 2 },
            { condition: "You're right and no guesser got it", who: "You", kind: "give", amount: 2 }
          ]
        },
        { name: "Fresh Eyes", previousName: "First Impression: Tonight", instruction: "Pick a target. If you met the target for the first time tonight, what impression would the target give you?" },
        { name: "Perfect Duo", instruction: "Pick a target and name an activity you and the target would be unusually good at together. If the target agrees, both players give 2. If the target disagrees, you drink 2." },
        { name: "Explain Yourself", instruction: "Share one strange personal rule or preference. Pick a player to explain why they think you have it." },
        { name: "Business Partners", instruction: "Pick a target. In 15 seconds, pitch a business you would start with the target. If the majority would invest, you and the target each give 2. Otherwise, you and the target each drink 1." },
        { name: "Alternate Career", instruction: "Give a target a surprising new career. The target has 10 seconds to explain why they would be great at it. If the answer is convincing, the target gives 2. Otherwise, the target drinks 2." },
        { name: "Chain Reaction", instruction: "Share a time you started something and left others to deal with the fallout." },
        { name: "Dating Bio", instruction: "Write a 3-sentence dating bio for a target. If the target would use it, you give 2. Otherwise, you drink 2." },
        { name: "Odd Habit", instruction: "Share something you do but are unsure whether anyone else does." },
        { name: "Guilty Song", instruction: "Share a song you are embarrassed to admit you love." },
        { name: "Still for Kids", instruction: "Name something intended for children that you will never outgrow. Anyone who also loves it drinks 1." },
        { name: "Petty Protest", instruction: "Share a harmless act of petty protest from work, school, or everyday life." },
        { name: "Style Regret", instruction: "Share an old style choice you are glad you stopped making. Anyone who thinks you should bring it back drinks 1." },
        { name: "Instant Skill", instruction: "Name one skill you would instantly learn if you could." },
        { name: "Useless Expertise", instruction: "Name a meaningless topic you could talk about for hours." },
        { name: "Discontinued Favorite", instruction: "Name one discontinued product you would bring back. Anyone who remembers it drinks 1. If nobody does, drink 2." },
        { name: "Loophole", instruction: "Share a loophole you exploited or would exploit. Anyone who would also use it drinks 1. If nobody would, drink 2." },
        { name: "Body Snatcher", instruction: "Pick a player and ask one question that could prove they have not been replaced by an impostor." },
        { name: "One-Day Trip", instruction: "Name a place you have never visited and plan your first 24 hours there. Anyone who would join you drinks 1. If nobody would, drink 2." },
        { name: "One-Star Review", instruction: "Pick a target. The target chooses a category: roommate, coworker, or travel companion. Review the target in that category. If the target disagrees with your review, you drink 1." },
        { name: "Character Build", instruction: "Give a target a class, ability and weakness. The target rates the build. If the target rates it good, you give 2. If the target rates it bad, you drink 2." },
        { name: "Fake Sponsor", instruction: "Pick a player and name the brand that should sponsor them. Explain why. If they approve, give 2." },
        { name: "Useless Superpower", instruction: "Give a player a superpower with a side effect. If they accept, you give 2. If not, you drink 2." },
        { name: "Exact Ten", instruction: "Close your eyes and say 'stop' when you think 10 seconds have passed. Another player times you. If you're within 1 second, you give 2. Otherwise, you drink 2." },
        { name: "Sound Detective", instruction: "Close your eyes. A chosen player makes a sound using an object nearby. Identify the object or drink 2." },
        { name: "Bluff Story", instruction: "Tell a short story, true or invented. Everyone votes. Each wrong voter drinks 2; each correct voter lets you drink 2." },
        { name: "Which Hand", instruction: "Hide a small object in one hand. Pick a guesser to say which hand holds it. If the guesser is right, you drink 3. If the guesser is wrong, the guesser drinks 3." },
        { name: "I Bet I Can", instruction: "Claim you can do something. Everyone bets yes or no, then you try. Losers of the bet drink 5." },
        { name: "Prophecy", instruction: "Predict something that will happen in-game before your next turn. If it does, give 5. If not, drink 2." },
        { name: "Mini Waterfall", instruction: "Your right neighbor starts a waterfall and you join in. You may stop only after your right neighbor stops." },
        { name: "Reverse Mini Waterfall", instruction: "You and your right neighbor start drinking. You may stop anytime. Your right neighbor may stop only after you stop." },
        { name: "Category Duel", instruction: "Pick a player and a category. Take turns naming items. First repeat, miss or long pause drinks 3." },
        { name: "Top Three", instruction: "Name 3 things. Your right neighbor ranks them in their head. Guess the exact order. If you're right, give 3. If you're wrong, drink 3." },
        { name: "Freeze", instruction: "Once before your next turn, freeze. First to notice gives 3." },
        { name: "Blind Artist", instruction: "Draw something with your eyes closed. The first to recognize the drawing gives 2. If nobody does, drink 2." },
        { name: "Neighbor Showdown", instruction: "Your left and right neighbors play Rock, Paper, Scissors. Guess the winner. If you guess correctly, give 2. If you guess wrong, drink 2. The loser of the match drinks 1." },
        { name: "Blind Touch", instruction: "Close your eyes while the other players find an object and place it in your hands. Feel it and make one guess. Guess right and give 2; guess wrong and drink 2." },
        { name: "Mystery Taste", instruction: "Close your eyes while another player picks a drink or snack on the table for you to taste. Identify it and give 2; miss and drink 2." },
        {
          name: "Number Clash",
          setup: "Pick an opponent. You and the opponent each show 1–5 fingers at the same time.",
          outcomes: [
            { condition: "Odd sum", who: "Opponent", kind: "drink", amount: "the sum" },
            { condition: "Even sum", who: "You", kind: "drink", amount: "the sum" }
          ],
          note: "The loser drinks at most 6, even if the total is higher."
        },

        { name: "Mind Meld", instruction: "Choose a partner. On 3, you and the partner each say a random word. Then count again and each say a word that links the previous 2 words. Repeat until both players say the same word. Both players get 3 tries after the first words. Match: both players give 2. No match: both players drink 2." },
        { name: "Bartender", instruction: "Make a drink for another player. They taste it and rate it from 0 to 5 stars. Give 1 per star." },
        { name: "Speed Portrait", instruction: "Draw another player. Use a 30-second timer if you like. If they keep the portrait, give 4. If they reject it, drink 4." },
        { name: "Mystery Price", instruction: "Pick a player and secretly write down a number from 1 to 6. They either drink 3, or take the hidden number without seeing it first." },
        { name: "Left or Right", instruction: "Secretly split 7 drinks between your two hands. Pick a target. The target chooses one hand and drinks that amount. You drink the rest." },
        { name: "Wrong Shoes", instruction: "Imagine swapping lives with your left neighbor. Say what part of your left neighbor's everyday life would be hardest for you. Your left neighbor decides if your answer is right. If it's right, your left neighbor drinks 2. If it's wrong, your left neighbor gives 2.", minPlayers: 2 },
        { name: "Elephant Memory", instruction: "Name the first card drawn this game without checking Card History. Right = give 8. Wrong = drink 2." },
        { name: "Mutual Friend", instruction: "Pick a partner and name someone you and the partner both know. You and the partner each secretly choose one word to describe that person, then reveal both words. Match: both players give 3. No match: both players drink 2.", minPlayers: 2 },
        {
          name: "Two-Horse Race",
          instruction: "Guess which two players have taken the most drinks. Reveal the top two in Card History or check Stats. Get both right and give 2. Otherwise, drink 4.",
          leaderboardTopic: "drinks_taken_top_two",
          minPlayers: 2
        },
        { name: "Final Girl", instruction: "Pick a target and describe a horror movie scenario. The target says what they would do, then the group votes on whether the target survives. If the target survives, you drink 2. If the target dies, the target drinks 2.", minPlayers: 2 },
        { name: "Dare Back", instruction: "Give a target a dare. The target can do it or dare you back. If the target dares you back, do the dare or drink 4. If the target does neither, the target drinks 3.", minPlayers: 2 },
        { name: "Mild Toxic Trait", instruction: 'Share a mild "toxic trait" you have, like replying three days late. Anyone who shares it drinks 1. If nobody does, you drink 2.' },
        { name: "Hard No", instruction: "Name something you would never try, no matter what. Anyone who would try it drinks 1." },
        { name: "Overrated Ritual", instruction: "Name a tradition or trend you think is overrated. Anyone who disagrees drinks 1." },
        { name: "Bad Habit Defender", instruction: "Share a bad habit you refuse to break and defend it in one sentence. If the group is convinced, give 2. If not, drink 2." },
        { name: "Make It Make Sense", previousName: "Explain Yourselves", instruction: "Name something lots of people do that you don't understand. Anyone who does it has to defend it or drink 2." },
        { name: "Conspiracy Corner", instruction: "Share a harmless conspiracy theory you half-believe. Anyone who also kind of believes it drinks 1. If nobody does, drink 2." },
        { name: "Small Joys", instruction: "Name a tiny thing that makes you irrationally happy. Anyone who feels the same drinks 1. If nobody does, drink 2." },
        { name: "Tiny Crisis", instruction: "Name a tiny thing that ruins your whole day. Anyone who relates drinks 1. If nobody does, drink 2." },
      ]
    }
  ],

  // Normaalikortit
  normalDeck: [
    makePenaltyCallCard("penalty_draw_single", "Draw a Penalty Card", "single"),
    makePenaltyCallCard("penalty_draw_group", "Everybody takes a Penalty card", "group"),
    makeDrinkCard("drink_1", "Drink 1", 1),
    makeDrinkCard("drink_2", "Drink 2", 2),
    makeDrinkCard("drink_3", "Drink 3", 3),
    makeDrinkCard("drink_4", "Drink 4", 4),
    makeDrinkCard("drink_5", "Drink 5", 5),
    makeDrinkCard("drink_6", "Drink 6", 6),
    makeDrinkCard("shot", "Shot", "Shot"),
    makeDrinkCard("shotgun", "Shotgun", "Shotgun"),
    makeGiveCard("give_1", "Give 1", 1),
    makeGiveCard("give_2", "Give 2", 2),
    makeGiveCard("give_3", "Give 3", 3),
    makeMixCard("drink_2_give_1", "Drink 2, Give 1", 2, 1),
    makeMixCard("drink_3_give_2", "Drink 3, Give 2", 3, 2),
    makeMixCard("drink_1_give_1", "Drink 1, Give 1", 1, 1),
    makeDrinkCard("everyone_drink_1", "Everyone drinks 1", 1, "all"),
    makeDrinkCard("everyone_drink_2", "Everyone drinks 2", 2, "all"),
    makeDrinkCard("everyone_drink_3", "Everyone drinks 3", 3, "all"),
    makeDrinkCard("everyone_shot", "Everyone: Shot", "Shot", "all"),
    makeDrinkCard("everyone_shotgun", "Everyone: Shotgun", "Shotgun", "all"),
    makeDrinkCard("everyone_shot_shotgun", "Everyone: Shot + Shotgun", "Shot+Shotgun", "all"),
  ],

  crowdChallenge: {
    name: "Crowd Challenge",
    subcategories: [
      { name: "The Bill", instruction: "The table owes 8 drinks. Everyone secretly picks 0–4 and reveals with their fingers. If the total is at least 8, everyone drinks their own number. If not, the lowest players drink 4." },
      { name: "Trickle Down", instruction: "Give 3 to a player. They give 2 to someone else, who then gives 1. Nobody can be picked twice.", minPlayers: 3 },
      { name: "Waterfall", instruction: "Starting with you, everyone begins drinking; each person can stop only when the person to their right stops." },
      { name: "Trivia Master", instruction: "You ask a trivia question. Anyone who answers wrong drinks 1. The first player to answer correctly gives 3." },
      { name: "Group RPS",   instruction: "Play Rock, Paper, Scissors as a group. Replay ties or three-way results. Eliminate losing signs until one winner remains. The winner gives 1 per player." },
      { name: "Categories", instruction: "Pick a category and go clockwise naming items; first repeat, pause, or miss drinks 2." },
      { name: "Pick a Side", previousName: "This or That?", instruction: "You choose two options. Everyone picks a side at the same time. Each player on the minority side drinks 1." },
      { name: "Overrated / Underrated", instruction: "Pick a thing (not a person). Everyone votes: overrated or underrated. Minority drinks 2." },
      { name: "Color Call", instruction: "Call out a color. Anyone not wearing that color drinks 1." },
      { name: "Fast Color Call", instruction: "Call out a color or material. Last to touch it drinks 2." },
      { name: "Reverse Waterfall", instruction: "Everyone starts drinking; you can stop anytime, but your right neighbor must stop after you." },
      { name: "Last Letter Chain", instruction: "Pick a category; each item must start with the last letter of the previous; first repeat or miss drinks 2." },
      { name: "Lowest Fingers", instruction: "Everyone secretly chooses 0–5 fingers. Reveal together. Lowest number drinks 2. Anyone who matches another player drinks 1 extra." },
      { name: "Glance & Sip", instruction: "Everyone looks at the same person (count to 3). Most looked-at drinks 3." },
      { name: "Show Most Recent Picture", instruction: "Everyone shows their most recent picture." },
      { name: "Race to the Bottom", instruction: "Last to finish their drink: Shot." },
      { name: "Hands Up", instruction: "The last player to raise a hand drinks 1 per hand in the room." },
      { name: "Group Selfie", instruction: "Take a group selfie together." },
      { name: "Fast Hands", instruction: "The first player to drink from their glass gives 4 to other players." },
      { name: "Matching Drink Check", instruction: "Everyone drinking the same beverage as you drinks 1. If nobody matches, you drink 1." },
      { name: "Name Length Ladder", instruction: "Compare first names only. Longest drinks 3. Shortest gives 1." },
      { name: "Birthday Roulette", instruction: "Nearest upcoming birthday gives 2. Farthest drinks 2." },
      { name: "Latest Google Search", instruction: "Everyone shows their most recent Google search." },
      { name: "Five-Word Movie Pitch", instruction: "Describe a movie in exactly 5 words. First correct guess gives 4. If nobody guesses, you drink 2." },
      {
        name: "Drinking Pot (d20)",
        setup: "Everyone commits 1–6 drinks to the pot, then rolls a d20.",
        outcomes: [
          { condition: "Lowest roll", who: "Loser", kind: "drink", amount: "the pot" }
        ],
        note: "If the lowest roll is tied, the tied players reroll until one loser remains.",
        tool: "dice"
      },
      { name: "Share a Secret", instruction: "Everyone shares one secret. Any player whose secret is voted lame drinks 1." },
      { name: "On Your Feet!", instruction: "Everyone stands up. Last one standing drinks 1." },
      { name: "Hear Me Out", instruction: "Everyone reveals their 'hear me out' crush." },
      { name: "Two Truths and a Lie", instruction: "Say two truths and one lie. Everyone that guesses the lie correctly gives 1." },
      { name: "Unpopular Opinion", instruction: "Share one unpopular opinion. If nobody agrees, drink 1. If everyone agrees, drink 3." },
      { name: "Silent Agreement", instruction: "State one opinion. Everyone who agrees drinks 1. No discussion." },
      { name: "Never Have I Ever", instruction: "Say 'Never have I ever...' and finish it. Anyone who has done it drinks 1, including you." },
      { name: "First Impression", instruction: "Everyone says one word about their first impression of you. Group picks the most accurate; that player gives 3." },
      {
        name: "Most Drinks Guess",
        instruction: "Everyone guesses who has taken the most drinks. Check Stats. Correct guesses may each give 1.",
        leaderboardTopic: "drinks_taken_max"
      },
      { name: "Cringe Archive", instruction: "Everyone shares one cringe moment." },
      { name: "Roast Circle", instruction: "Everyone roasts themselves in one sentence. You pick the weakest; they drink 2." },
      { name: "Room Alias", instruction: "Describe an object in the room without saying its name. First correct guess gives 2." },
      { name: "Instant Opinion", instruction: "Name a topic. Everyone instantly gives a one-word opinion. Anyone silent drinks 3." },
      { name: "One's Gotta Go", instruction: "Name 3 things in one category. Everyone points to one to remove. Minority choice drinks 1." },
      { name: "Bet the Number", instruction: "Ask a numeric question. Everyone guesses once. Closest without going over gives 3. Over drinks 1. If all go over, everyone drinks 1." },
      { name: "Guess My Score", instruction: "Name something and secretly rate it from 1 to 10. Everyone guesses the rating. An exact guesser gives 3. The farthest guesser drinks 2.", minPlayers: 2 },
      { name: "Spot the Difference", instruction: "Pick a guesser. The guesser closes their eyes while you change one thing on the table. The guesser opens their eyes and gets one guess at what changed. If correct, the guesser gives 2. Otherwise, the guesser drinks 2.", minPlayers: 2 },
      { name: "Rhyme Crime", instruction: "Pick a word. Going clockwise, everyone takes turns saying a word that rhymes with it. First to repeat, miss or hesitate drinks 3.", minPlayers: 2 },
      { name: "Chaos Referendum", instruction: "Group vote together: either everybody drinks 6 OR everybody takes a Penalty card.", action: ACTION_CODES.CHAOS_REFERENDUM_GROUP },
      { name: "Song Association", instruction: "You say one word. First to sing a lyric containing that word gives 3." },
      { name: "Flirting Style", instruction: "Everyone describes their flirting style in 3 words. Group picks the cringiest answer; that player drinks 2." },
      { name: "Cancel Confession", instruction: "Everyone shares one reason they could get cancelled. Group votes for the most believable confession; that player gives 2." },
      { name: "Majority Rules", instruction: "Ask a yes/no question. Minority side drinks 2." },
      { name: "Silent Lineup", instruction: "Line up by birth month without speaking. If your group breaks silence, everyone drinks 1." },
      { name: "Lightning Category", instruction: "Pick a category. Go around fast; first blank, repeat, or long pause drinks 2." },
      { name: "Common Ground", instruction: "Everyone quickly says one thing they did this week. Anyone whose answer matches someone else's drinks 1." },
      { name: "Tempo Tap", instruction: "Start a table tap rhythm. First player to break rhythm drinks 2." },
      {
        name: "Stats Bounty",
        instruction: "Everyone points to who gave the most drinks. Check Stats. Wrong guess drinks 1.",
        leaderboardTopic: "drinks_given_max"
      },
      { name: "Moral Dilemma", instruction: "Create a harmless moral dilemma with two choices. Everyone chooses at the same time; the minority drinks 1." },
      { name: "Get Away With It", instruction: "Everyone names something you get away with that they never could. Choose the most accurate answer; that player gives 2." },
      { name: "Underrated Trait", instruction: "Everyone names one thing they appreciate about you that others might overlook." },
      { name: "Dream Headline", instruction: "Everyone invents a news alert that would make the player on their left extremely happy." },
      { name: "Dating Warning", instruction: "Everyone gives one warning to someone considering dating you. Choose the most accurate answer; that player gives 2." },
      { name: "Bad Influence", instruction: "Everyone names one habit, phrase, or interest they picked up from you. Choose the most accurate answer; that player gives 2." },
      { name: "Mystery Trait", instruction: "Everyone names one thing about you they will never understand." },
      { name: "Different Taste", instruction: "Everyone names something they love but expect you to hate. Anyone whose choice you actually like drinks 1." },
      { name: "Fake Awards", instruction: "Everyone gives the player on their left an award based on tonight." },
      { name: "Finger Gun", instruction: "First player to point at someone and shout 'Bang!' shoots them. The target drinks 3." },
      { name: "Count to Twenty", instruction: "Count to 20 as a group. Everyone who spoke at once drinks 3. (max 3 attempts)." },
      { name: "Floor Is Lava", instruction: "Last player with feet off the floor drinks 4." },
      { name: "Sacrifice", instruction: "The group has 10 seconds to agree on one player to drink 6. No agreement: everyone drinks 3." },
      { name: "Highest Alone", instruction: "Everyone shows 1-5 fingers. Matching numbers drink 2. The highest unmatched number gives that many." },
      { name: "Spin the Bottle", instruction: "Spin a bottle. The player it points at drinks as many as there are players in the circle.", minPlayers: 2 },
      { name: "Trust Fall", instruction: "Everyone secretly chooses Trust or Betray, then reveals at the same time. If everyone chooses Trust, everyone drinks 1. If exactly one player chooses Betray, they give 6. If two or more choose Betray, each of them drinks 6.", minPlayers: 2 },
      { name: "Coin Royale", instruction: "Everyone calls heads or tails, then flip a coin. Anyone who guessed wrong drinks 1 and is out. Keep flipping with the remaining players until only one is left. The last one standing gives 4. If everyone guesses wrong, flip again with the same players.", minPlayers: 2 },      { name: "Drawing Straws", instruction: "On 3, everyone points at who should get an extra turn. Select the player with the most votes. They take an extra turn now, then the regular turn order resumes.", minPlayers: 2, action: ACTION_CODES.DRAWING_STRAWS },
      { name: "Wheel Party", instruction: "Everyone spins the wheel once and follows their own result." },
      { name: "Mob Rule", instruction: "Everyone votes: you drink 4 or give 4. The majority decides. Tie: you drink 2.", minPlayers: 2, action: ACTION_CODES.MOB_RULE },
      { name: "Birth Order", instruction: "Only children drink 2. Oldest siblings give 2. Youngest siblings drink 2. Middle children are safe." },
      { name: "Weekly Lowlights", instruction: "Everyone shares the worst moment of their week. The group picks the winner, who gives 3.", minPlayers: 2 },
      { name: "Who's Who", instruction: "Describe a player in 3 words without naming them. On 3, everyone else points at who they think it is. Each correct guesser gives 2. Each wrong guesser drinks 1. If nobody is right, you drink 3.", minPlayers: 2 },
      { name: "Survival Clock", instruction: "Name something to live without, like your phone, coffee or heating. On 3, everyone says how long they'd last. The shortest time drinks 2. The longest has to justify it, and if the others don't buy it, they drink 3.", minPlayers: 2 },
      { name: "New Law", instruction: "Propose one new law, serious or ridiculous. Everyone votes for or against at once. If it passes, give 3. If it fails, drink 3.", minPlayers: 2 },
      { name: "Deal Breaker", instruction: 'Describe a perfect partner, job or apartment with one fatal flaw. On 3, everyone votes "deal" or "no deal". The minority drinks 2.', minPlayers: 2 },
      { name: "Ladder (2 Turns)", instruction: "Going clockwise from you at 1, each player drinks 1 more than the previous player. Any player may choose Shot on their own turn to reset the count to 1. The ladder ends after each player has had 2 turns.", minPlayers: 2 },
      { name: "Countdown", instruction: "Start at 15. Going clockwise, each player lowers the number by 1, 2 or 3 and drinks the amount they took off. Bringing the count to 0 also means Shot.", minPlayers: 2 },
      { name: "Bomb", instruction: 'Secretly pick a number from 1 to 30. Going clockwise, players name a number, and you answer "higher" or "lower". Whoever hits the bomb drinks 5.', minPlayers: 2 },
      { name: "Hit Me Baby One More Time", instruction: "Starting with you and going clockwise, each player rolls a d12 and adds up their rolls. Each roller may stop whenever they like. A roller who goes over 21 busts and drinks 4. When everyone has played, the player with the highest total gives 5. If the highest total is tied, each tied player gives 5.", minPlayers: 2 },
      { name: "Mulligan", instruction: "Everyone rolls a d12. Starting with you and going clockwise, each player can reroll as many times as they want, but every reroll costs 1 sip. Only each roller's last roll counts. The player with the lowest final roll drinks 4.", minPlayers: 2 },
      { name: "Weird Flex", instruction: "Name something weird you do. On 3, everyone shows thumbs up if they do it too. If nobody does, drink 3. If everyone does, give 3.", minPlayers: 2 },

    ]
  },

  special: {
    name: "Special Card",
    subcategories: [
      {
        name: "Inflation (4 Turns)",
        instruction: "For 4 turns, every Drink and Give amount is 1 higher.",
        effect: { type: EFFECT_TYPES.INFLATION, turns: 4, global: true }
      },
      { name: "Hitman", instruction: "Secretly write down a target. If someone else makes that player drink before your next turn, give 4. If not, drink 4." },
      { name: "Four or Fate", instruction: "Drink 4, or roll a d8 and drink the result." },
      { name: "Feeling Lucky?", instruction: "Roll a d12 as many times as you want, adding up the total. Stop at 18–21 and give 4. End up under 18 or over 21 and drink 4." },
      { name: "Safe or Spicy", instruction: "Choose one: give 3, or flip a coin. Heads: give 6. Tails: drink 6." },
      {
        name: "Pressure Cooker (7 Turns)",
        instruction: "A pot starts at 1 and grows by 1 every turn. On their own turn, any player can open it and flip a coin: heads, give the pot; tails, drink it. If nobody opens it within 7 turns, the last player drinks it.",
        effect: { type: EFFECT_TYPES.PRESSURE_COOKER, turns: 7, global: true }
      },
      { name: "Second Opinion", instruction: "Spin the wheel. You may drink 3 to spin again and keep the second result." },
      { name: "Wheel Veto", instruction: "Spin the wheel. Any one player may veto the result. If someone does, they spin instead and perform the new result. Otherwise, follow your original result.", minPlayers: 2 },
      { name: "Witching Hour", instruction: "If it's after midnight, everyone drinks 3. If not, you give 3." },
      { name: "Skip the Line", instruction: "Skip the next player's turn. They give 16 as compensation.", action: ACTION_CODES.SKIP_THE_LINE },
      { name: "Card Swap", instruction: "Pick a target. You draw the target's next card, and the target draws yours.", action: ACTION_CODES.CARD_SWAP },
      { name: "Snake Eyes", instruction: "Roll 2 d6. Two 1s: everyone else drinks 6. Any other double: give 6. Otherwise, drink 2." },
      { name: "Pocket Tax", instruction: "Everyone drinks 1 per item they hold.", action: ACTION_CODES.POCKET_TAX },
      { name: "Odds Drink", instruction: "Roll 1-10. Odd result: you drink that many. Even result: you give that many." },
      { name: "Even Drink", instruction: "Roll 1-10. Even result: you drink that many. Odd result: you give that many." },
      miniKing,
      { name: "Everybody Drink", instruction: "Everyone drinks 1 and clinks glasses.", action: ACTION_CODES.EVERYBODY_DRINK_CLINK },
      { name: "Double Social", instruction: "Everyone drinks 2." },
      { name: "Youngest Drinks", instruction: "The youngest player drinks 1." },
      { name: "Respect Your Elders", instruction: "The oldest player drinks 1." },
      { name: "Shield Check", instruction: "If you hold any item, give 2. If you hold none, drink 2.", itemRelated: true },
      { name: "Crowd Tax", instruction: "If there are 6+ players, everyone drinks 2. Otherwise, everyone drinks 1." },
      {
        name: "Third Person (4 Turns)",
        instruction: "Choose a target. For 4 turns, the target must refer to themselves in the third person. The target drinks 3 when they slip.",
        effect: { type: EFFECT_TYPES.THIRD_PERSON, turns: 4, needsTarget: true }
      },
      {
        name: "Library Rules (4 Turns)",
        instruction: "Choose a target. For 4 turns, the target may only whisper. The target drinks 3 if they speak in a normal voice.",
        effect: { type: EFFECT_TYPES.WHISPER_MODE, turns: 4, needsTarget: true }
      },
      {
        name: "Pointless (6 Turns)",
        instruction: "For 6 turns, anyone who points at something or someone drinks 6.",
        effect: { type: EFFECT_TYPES.NO_POINTING, turns: 6 }
      },
      {
        name: "One-Word Answers (4 Turns)",
        instruction: "Choose a target. For 4 turns, the target may answer questions using only one word. The target drinks 4 when they slip.",
        effect: { type: EFFECT_TYPES.ONE_WORD_ANSWERS, turns: 4, needsTarget: true }
      },
      {
        name: "Royal We (4 Turns)",
        instruction: "Choose a target. For 4 turns, the target must refer to themselves as 'we'. The target drinks 3 when they slip.",
        effect: { type: EFFECT_TYPES.ROYAL_WE, turns: 4, needsTarget: true }
      },
      {
        name: "Eye Contact Rule (6 Turns)",
        instruction: "For 6 turns, anyone giving drinks must maintain eye contact with the recipient while the recipient drinks. The giver drinks 4 if they break eye contact.",
        effect: { type: EFFECT_TYPES.EYE_CONTACT_RULE, turns: 6 }
      },
      {
        name: "Poetic Justice (3 Turns)",
        instruction: "Choose a target. For the next 3 turns, everything the target says must rhyme. The target drinks 2 when they slip.",
        effect: { type: EFFECT_TYPES.POETIC_JUSTICE, turns: 3, needsTarget: true }
      },
      {
        name: "Toast of the Town (5 Turns)",
        instruction: "For the next 5 turns, anyone giving drinks must first make a one-sentence toast. The giver drinks 2 if they skip the toast.",
        effect: { type: EFFECT_TYPES.TOAST_OF_THE_TOWN, turns: 5 }
      },
      {
        name: "Invisible Microphone (4 Turns)",
        instruction: "Choose a target. For 4 turns, the target must hold an imaginary microphone whenever they speak. The target drinks 3 when they slip.",
        effect: { type: EFFECT_TYPES.INVISIBLE_MICROPHONE, turns: 4, needsTarget: true }
      },
      {
        name: "Slow Motion (4 Turns)",
        instruction: "Choose a target. For 4 turns, the target must move and speak entirely in slow motion. The target drinks 3 if they break character.",
        effect: { type: EFFECT_TYPES.SLOW_MOTION, turns: 4, needsTarget: true }
      },
      {
        name: "Pinky Rule (6 Turns)",
        instruction: "For 6 turns, everyone must raise their pinky while drinking. Anyone who forgets drinks 2.",
        effect: { type: EFFECT_TYPES.PINKY_RULE, turns: 6 }
      },
      {
        name: "Maybe Mode (5 Turns)",
        instruction: "For 5 turns, nobody may say 'yes' or 'no'. Anyone who slips drinks 1.",
        effect: { type: EFFECT_TYPES.NO_YES_NO, turns: 5 }
      },
      {
        name: "Secret Rule (5 Turns)",
        instruction: "Invent a hidden rule and write it down. For 5 turns, breakers drink 1. Whoever guesses the rule gives 3 and ends it.",
        effect: { type: EFFECT_TYPES.SECRET_RULE, turns: 5 }
      },
      { name: "Wheel Gamble", instruction: "Spin the wheel once. Accept the result or spin again. The second result is doubled and cannot be refused." },
      { name: "Wheel Dealer", instruction: "Spin the wheel twice. Assign the two results to two different players. One of them may be you." },
      { name: "Wheel Mirror", instruction: "Pick a target, then spin the wheel. You and the target receive the same result." },
      { name: "Wheel Choice", instruction: "Spin the wheel twice. Choose which result applies to you. Your left neighbor receives the other result." },
      { name: "Hush Money", instruction: "Spin the wheel. Any player may drink 2 to cancel your result." },
      {
        name: "Click or Treat",
        instruction: "Open Russian Roulette in Tools. Pull the trigger once. Click: give 2. Bang: drink 6."
      },
      {
        name: "Wrong Gun, Buddy",
        instruction: "Open Russian Roulette in Tools. Pull the trigger up to 5 times. After each click, you may stop and give 3 per click. Bang: Shotgun. You give nothing."
      },
      {
        name: "Hot Potato (Loaded)",
        instruction: "Open Russian Roulette in Tools. Starting with you, players take turns pulling the trigger. Whoever gets the bang drinks 6."
      },
      {
        name: "Russian Roulette: Duel",
        instruction: "Open Russian Roulette in Tools. Choose an opponent. Take turns pulling the trigger, starting with you. Whoever gets the bang drinks 6."
      },
      {
        name: "Russian Roulette: Place Your Bets",
        instruction: "Open Russian Roulette in Tools. Everyone else guesses 'click' or 'bang', then you pull once. Wrong guessers drink 3; correct 'bang' guessers give 3. If you get a bang, drink 3."
      },
      {
        name: "Russian Roulette: Double Trouble",
        instruction: "Open Russian Roulette in Tools. Pull the trigger twice. 2 clicks: give 6. Bang: drink 6."
      },
      {
        name: "Quack Casino",
        instruction: "Open Duck Race in Tools. Each player picks a duck and bets 1–5 drinks. Start the race. Each bettor whose duck wins gives their bet. The other bettors drink their bets."
      },
      {
        name: "Lone Duck",
        instruction: "Open Duck Race in Tools. Only you play. Pick a duck, bet 1–5 drinks and start the race. If your duck wins, give double your bet. If not, drink your bet."
      },
      {
        name: "Duck Off",
        instruction: "Open Duck Race in Tools. Choose an opponent. You and the opponent pick different ducks and each bet 1–5 drinks, then start the race. The bettor whose duck finishes higher gives their bet. The other bettor drinks their bet."
      },
      {
        name: "Duck Race: Head to Head",
        instruction: "Open Duck Race in Tools. Choose an opponent. You and the opponent pick different ducks and start the race. The player whose duck finishes behind the other drinks 4."
      },
      {
        name: "Duck Race: Golden Race",
        instruction: "Open Duck Race in Tools. Each player picks a duck and bets 1–6 drinks. Start the race. Each bettor whose duck wins gives double their bet. The other bettors drink double their bets."
      },
      {
        name: "Duck It All",
        instruction: "Open Duck Race in Tools. Each player picks a duck and bets 4. Start the race. Each bettor whose duck wins gives 4. The other bettors drink 4."
      },
      {
        name: "Sitting Duck",
        instruction: "Open Duck Race in Tools. Each player picks the duck they think will finish last. Start the race. Each correct guesser gives 3. Each wrong guesser drinks 3."
      },
      {
        name: "Duck Race: Switcheroo",
        instruction: "Open Duck Race in Tools. Everyone picks a duck, then start the race. During the first 5 seconds, you may drink 1 to switch ducks once. If your final duck wins, give 2. If not, drink 2."
      },
      {
        name: "Duck Race: Underbird",
        instruction: "Open Duck Race in Tools. You are betting on The Underbird. Bet 1–4 drinks and start the race. If The Underbird wins, give triple your bet. If not, drink your bet."
      },
      {
        name: "Quack or Nothing",
        instruction: "Open Duck Race in Tools. Only you play. Pick a duck and start the race. If it wins, you may give 3 or race again: win again to give 12, or lose and drink 6. If your first duck loses, drink 3."
      },
      {
        name: "Ball Knows Best",
        instruction: "Open Plinko and drop exactly one ball. You perform the result where it lands.",
        plinko: { mode: "one", dropLimit: 1 }
      },
      {
        name: "Ball Pit Party",
        instruction: "Roll a d4, then open Plinko and drop as many balls as you like. Perform every result.",
        plinko: { mode: "d4" }
      },
      {
        name: "Plan B",
        instruction: "Open Plinko and drop two balls. After both land, choose one result to perform; ignore the other.",
        plinko: { mode: "choose-one", dropLimit: 2 }
      },
      {
        name: "Bounce Back",
        instruction: "Choose another player, then drop one Plinko ball. The chosen player performs the result instead of you.",
        plinko: { mode: "target", dropLimit: 1 }
      },
      {
        name: "Misery Loves Company",
        instruction: "Choose another player as the target, then drop one Plinko ball. You and the target both perform the full result.",
        plinko: { mode: "shared", dropLimit: 1 }
      },
      {
        name: "Double or Nothing",
        instruction: "Drop one Plinko ball. Either accept that result, or reject it and drop two new balls. If you continue, perform both new results and ignore the first.",
        plinko: { mode: "double-or-nothing", dropLimit: 3 }
      },
      {
        name: "Ball Storm",
        instruction: "Open Plinko and press Drop all to release one ball per player. When all balls land, each player follows the result next to their own name.",
        plinko: { mode: "ball-storm" }
      },
      {
        name: "Golden Ball",
        instruction: "Drop one Plinko ball. Double only the Give amount of its result; Drink and Shot amounts stay unchanged.",
        plinko: { mode: "golden", dropLimit: 1, giveMultiplier: 2 }
      },
      {
        name: "Cursed Ball",
        instruction: "Drop one Plinko ball. Double only the Drink amount of its result; Give and Shot amounts stay unchanged.",
        plinko: { mode: "cursed", dropLimit: 1, drinkMultiplier: 2 }
      },
      { name: "Lucky Seven", instruction: "Roll 2 d6. Total 7: give 7. Otherwise drink 2." },
      { name: "Dice Duel", instruction: "Pick a player. Both roll a d20. Loser drinks the difference (max 8)." },
      { name: "Mini Pot (d20)", instruction: "Pick a player. You each put 1–6 drinks in the pot and roll a d20. The lower roll drinks the whole pot. Re-roll ties." },
      { name: "Higher or Lower", instruction: "Roll a d20, then guess if the next roll is higher or lower. Correct: give 3; wrong: drink 3. A tie means everyone drinks 1." },
      { name: "Bounty Roll", instruction: "Pick an opponent. You and the opponent both roll a d20. If you win, the opponent drinks 4. If you lose, you drink 2." },
      {
        name: "The Bank",
        instruction: "Until your next turn, each time another player draws a card that makes them drink, the Bank grows by 1 (max 10). "
          + "They still drink their own card as normal. On your next turn, pick heads or tails to mean drink, then flip a coin. "
          + "Your side: you drink the number in the Bank. Other side: give the number in the Bank.",
        effect: { type: EFFECT_TYPES.BANK, untilNextTurn: true },
        statusOnly: true
      },
      { name: "High Roller", instruction: "Everyone rolls a d6. Highest gives 3. Lowest drinks 3. Ties re-roll." },
      {
        name: "Stats Equalizer",
        instruction: "Player(s) with the most Drinks taken give the difference to the player(s) with the fewest (max 6).",
        leaderboardTopic: "drinks_taken_spread"
      },
      {
        name: "Ditto Bait (4 Turns)",
        instruction: "For the next 4 turns, whenever Ditto triggers for anyone, you give 6.",
        effect: { type: EFFECT_TYPES.DITTO_BAIT, turns: 4 }
      },
      { name: "Call Your Shot", instruction: "Call heads or tails, then flip the coin. Correct call: give 3. Wrong call: drink 3." },
      { name: "Call It, Pal", instruction: "Pick a caller. The caller calls heads or tails, then you flip the coin. If the call is right, you drink 3. If the call is wrong, the caller drinks 3.", minPlayers: 2 },
      { name: "Wheel Hijack", instruction: "Before spinning the wheel, any player may volunteer to take the result. If nobody volunteers, spin the wheel and double the result for yourself." },
      {
        name: "Sugar Daddy Tax",
        instruction: "Player(s) with the most Drinks given drink 2.",
        leaderboardTopic: "drinks_given_max"
      },
      {
        name: "Least Penalized Bonus",
        instruction: "Player(s) with the fewest Penalties give 2.",
        leaderboardTopic: "penalties_min"
      },
      {
        name: "Lightweight Tax",
        instruction: "The player with the fewest drinks so far drinks 1.",
        leaderboardTopic: "drinks_taken_min"
      },
      {
        name: "Training Wheels Off",
        instruction: "The player with the fewest Drinks taken drinks the difference between their total and the second-fewest player's total (max 8).",
        leaderboardTopic: "drinks_taken_bottom_gap",
        minPlayers: 2
      },
      {
        name: "Party Sponsor",
        instruction: "The drunkest player gives 3.",
        leaderboardTopic: "drinks_taken_max"
      },
      { name: "Table for One", instruction: "All single players drink 1." },
      { name: "Love Tax", instruction: "All players in a relationship drink 2." },
      { name: "Flush Fund", instruction: "The player who last used the bathroom drinks 1." },
      { name: "Lilo and Stitch", instruction: "Drink 1 per sibling you have." },
      { name: "Sloth", instruction: "Lie on your back and drink 3." },
      { name: "To The Western Sky", instruction: "Your left neighbor drinks 2." },
      { name: "Social Distancing", instruction: "Everyone drinks if they are sitting less than 1 meter apart." },
      { name: "Host Tax", instruction: "The host drinks 1 per player at the table." },
      { name: "Last Arrival", instruction: "The last player to arrive drinks the same amount as the most recent Drink card value in Card History." },
      { name: "Battery Debt", instruction: "Everyone shows phone battery %. Lowest battery drinks the difference to the highest battery (rounded down, max 8)." },
      {
        name: "Notification Curse (10 Turns)",
        instruction: "For the next 10 turns, if your phone gets a notification, you drink 1.",
        effect: { type: EFFECT_TYPES.NOTIFICATION_CURSE, turns: 10 }
      },
      { name: "Last to Drink", instruction: "The player who drank most recently drinks 3." },
      { name: "Generation Gap Bill", instruction: "Find the oldest and youngest players. The oldest drinks the age difference." },
      { name: "Generation Gap Rebate", instruction: "Find the oldest and youngest players. The youngest drinks the age difference." },
      { name: "Pessimist's Penalty", instruction: "Anyone whose drink is below the halfway mark must finish it." },
      { name: "Straight-Line Test", instruction: "Walk in a straight line. If you succeed, give 2. If you fail, drink water." },
      { name: "Encore", instruction: "Repeat the last Drink card value and drink it again. (If last was Everyone drinks, only you repeat it.)" },
      { name: "Left-Handed Justice", instruction: "If you are left-handed: give 2. If not: drink 1. (Yes, it's unfair.)" },
      { name: "Give Echo", instruction: "Give the last 'Give X' value shown in Card History. If none, give 2." },
      { name: "Rewind", instruction: "Choose any earlier Drink card from Card History. Then pick a player to perform it." },
      { name: "No U", instruction: "Redirect the most recent Drink/Give aimed at you to another player. If none applies, drink 1." },
      { name: "Bounty Hunter (6 Turns)", instruction: "Put a bounty on a target. The first player to make the target say \"yes\" gives 4. If nobody makes the target say \"yes\" within 6 turns, the target gives 4." },
      {
        name: "Politician Mode (4 Turns)",
        instruction: "Choose a target (you may choose yourself). For the next 4 turns, the target may speak only lies. The target drinks 2 if they tell the truth.",
        effect: { type: EFFECT_TYPES.LIE_MODE, turns: 4, needsTarget: true }
      },
      {
        name: "Domino Curse (6 Turns)",
        instruction: "Choose a target (you may choose yourself). For the next 6 turns, whenever the target drinks, all other players drink 1.",
        effect: { type: EFFECT_TYPES.DOMINO_CURSE, turns: 6, needsTarget: true }
      },
      {
        name: "Nemesis Mark (3 Turns)",
        instruction: "Pick one nemesis for 3 turns. Whenever they drink, you may give 1.",
        effect: { type: EFFECT_TYPES.NEMESIS_MARK, turns: 3, needsTarget: true }
      },
      {
        name: "Forbidden Word (8 Turns)",
        instruction: "Set one forbidden word for 8 turns. Anyone saying it drinks 1.",
        effect: { type: EFFECT_TYPES.FORBIDDEN_WORD, turns: 8 }
      },
      {
        name: "Question Master (6 Turns)",
        instruction: "You are Question Master for 6 turns. If someone answers your question directly, they drink 2.",
        effect: { type: EFFECT_TYPES.QUESTION_MASTER, turns: 6 }
      },
      {
        name: "Double Drinks (5 Turns)",
        instruction: "For the next 5 turns, every drink amount you take is doubled.",
        effect: { type: EFFECT_TYPES.DOUBLE_DRINKS, turns: 5 }
      },
      {
        name: "Double Drinks Target (5 Turns)",
        instruction: "Pick one player (you may choose yourself). For the next 5 turns, every drink amount they take is doubled.",
        effect: { type: EFFECT_TYPES.DOUBLE_DRINKS, turns: 5, needsTarget: true }
      },
      {
        name: "Share Penalty",
        instruction: "Reveal a Penalty card now and share that same penalty with one other player.",
        action: ACTION_CODES.SHARE_PENALTY_LOCKED
      },
      { name: "Fun for Whole Family", instruction: "Roll the Penalty deck once. The same penalty applies to all players.", action: ACTION_CODES.PENALTY_ALL_MANUAL },
      { name: "Water Break", instruction: "Drink some water or choose Shot." },
      { name: "Little Unfair", instruction: "If you have an item, give 3. If not, drink 3.", itemRelated: true },
      {
        name: "Clean Sheet Punishment",
        instruction: "If your Penalties are 0, draw a Penalty Card.",
        leaderboardTopic: "player_penalties"
      },
      {
        name: "Philanthropist Award",
        instruction: "Player(s) with the most Drinks given give 3.",
        leaderboardTopic: "drinks_given_max"
      },
      {
        name: "Quiet Hands",
        instruction: "Player(s) with the least Drinks given drink 2.",
        leaderboardTopic: "drinks_given_min"
      },
      {
        name: "Sponge Payout",
        instruction: "Player(s) with the most Drinks taken give 2.",
        leaderboardTopic: "drinks_taken_max"
      },
      {
        name: "Penalty Veteran Reward",
        instruction: "Player(s) with the most Penalties give 5.",
        leaderboardTopic: "penalties_max"
      },
      {
        name: "Untouched Tank",
        instruction: "Check the Stats page. If your Drinks taken is 0, drink 9.",
        leaderboardTopic: "player_drinks_taken"
      },
      {
        name: "No-Show Giver",
        instruction: "If your Drinks given is 0, drink 9.",
        leaderboardTopic: "player_drinks_given"
      },
      {
        name: "Mix Master",
        instruction: "Player(s) with the highest Drink + Give count drink 3 and give 3.",
        leaderboardTopic: "mix_total_max"
      },



      {
        name: "Who Knows You",
        instruction:
          "Ask a guesser a question about yourself. If the guesser is wrong, the guesser drinks 3. If the guesser is right, you drink 3.",
        action: ACTION_CODES.WHO_KNOWS_YOU
      },
      {
        name: "Double Down",
        previousName: "Double or Nothing (d6)",
        instruction:
          "Drink 4, or go double or nothing: roll a d6. On 4-6, you drink nothing. On 1-3, you drink 8.",
        action: ACTION_CODES.DOUBLE_OR_NOTHING_D6
      },

      // ===== NEW ONE-SHOT LOGIC CARDS =====
      {
        name: "Risky Roll (d20)",
        instruction: "Roll a d20. On 1: you down your drink. On 20: everyone else downs. On 2-19: nothing happens.",
        action: ACTION_CODES.RISKY_ROLL_D20
      },
      {
        name: "The Collector",
        instruction: "If you currently have the MOST items, you drink as many as you have items.",
        action: ACTION_CODES.COLLECTOR
      },
      {
        name: "The Minimalist",
        instruction: "If you have 0 items, give 1 per item held by other players.",
        action: ACTION_CODES.MINIMALIST
      },
      {
        name: "Drink and Draw Again",
        instruction: "Drink 1. Your turn does not pass; draw new cards.",
        action: ACTION_CODES.DRINK_AND_DRAW_AGAIN
      },
      {
        name: "Chaos Button",
        instruction: "Choose one: everyone drinks 3 now, OR you drink 1 and draw one extra card.",
        action: ACTION_CODES.CHAOS_BUTTON
      },
      {
        name: "Selfish Switch",
        instruction: "Choose one: drink 4, OR give 6.",
        action: ACTION_CODES.SELFISH_SWITCH
      },
      {
        name: "Mercy or Mayhem",
        instruction: "Choose one: everyone drinks 1, OR pick one player (including yourself) to drink 4.",
        action: ACTION_CODES.MERCY_OR_MAYHEM
      },
      {
        name: "Last Call Insurance",
        instruction: "Choose one: Shot, OR everyone drinks 2.",
        action: ACTION_CODES.LAST_CALL_INSURANCE
      },
      {
        name: "Penalty Insurance",
        instruction: "Choose one: draw a Penalty card now, OR drink 5 to avoid the penalty.",
        action: ACTION_CODES.PENALTY_INSURANCE
      },
      {
        name: "Deal with Devil",
        instruction: "Choose one: draw a Penalty card, then give 6 drinks total, OR drink 4.",
        action: ACTION_CODES.DEAL_WITH_DEVIL
      },
      {
        name: "Immunity or Suffer",
        instruction: "Choose one: gain an Immunity item and drink 5, OR skip the item and drink 2.",
        action: ACTION_CODES.IMMUNITY_OR_SUFFER
      },
      {
        name: "Item Buyout",
        instruction: "Choose one: discard 1 item and give 8, OR keep your items and drink 3.",
        action: ACTION_CODES.ITEM_BUYOUT
      },
      {
        name: "Final Offer",
        instruction: "Choose one: Shot and end your turn, OR drink 5 and draw one extra card.",
        action: ACTION_CODES.FINAL_OFFER
      },
      {
        name: "Cold Exit",
        instruction: "Choose one: drink 4 and end your turn, OR give 2 and redraw cards.",
        action: ACTION_CODES.COLD_EXIT
      },
      {
        name: "All-In Tax",
        instruction: "Choose one: drink 6, OR give 6 and draw a Penalty card.",
        action: ACTION_CODES.ALL_IN_TAX
      },
      {
        name: "Effect Surge",
        instruction: "If any timed effect is active, everyone drinks 3.",
        action: ACTION_CODES.IF_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3
      },
      {
        name: "Calm Table Tax",
        instruction: "If no timed effects are active, everyone drinks 3.",
        action: ACTION_CODES.IF_NO_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3
      },
      {
        name: "Mutual Damage",
        instruction: "Choose one: you and one player (including yourself) drink 3, OR everyone else drinks 1.",
        action: ACTION_CODES.MUTUAL_DAMAGE
      },
      {
        name: "King's Tax (6 Turns)",
        instruction: "Choose a temporary king for 6 turns (you may choose yourself). Anyone who interrupts the king drinks 2.",
        effect: { type: EFFECT_TYPES.KINGS_TAX, turns: 6, needsTarget: true }
      },
      {
        name: "Delayed Reaction (3 Turns)",
        instruction: "No instant reactions for 3 turns. If you react in under 2 seconds, drink 1.",
        effect: { type: EFFECT_TYPES.DELAYED_REACTION, turns: 3 }
      },
      {
        name: "Identity Crisis (4 Turns)",
        instruction: "Choose two players. For 4 turns, both players use each other's names. A chosen player who uses the wrong name drinks 1.",
        effect: { type: EFFECT_TYPES.NAME_SWAP, turns: 4 }
      },
      {
        name: "Table Manners (4 Turns)",
        instruction: "For 4 turns, each player must put their drink on the table before speaking. Anyone who breaks the rule drinks 1.",
        effect: { type: EFFECT_TYPES.GLASS_DOWN, turns: 4 }
      },

      // ===== EFFECT CARDS =====
      {
        name: "Trading Places (4 Turns)",
        instruction: "Choose another player as the target. For the next 4 turns, whenever you would drink, the target drinks instead. Whenever the target would drink, you drink instead.",
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.TRADING_PLACES, turns: 4, needsTarget: true, allowSelf: false }
      },
      {
        name: "Opposite Day (3 Turns)",
        instruction: "For the next 3 turns, every Give becomes Drink and every Drink becomes Give.",
        effect: { type: EFFECT_TYPES.OPPOSITE_DAY, turns: 3, global: true }
      },
      {
        name: "Formal Dinner (4 Turns)",
        instruction: "For the next 4 turns, everyone must address each other as 'Sir' or 'Madam'. Anyone who slips drinks 2.",
        effect: { type: EFFECT_TYPES.FORMAL_DINNER, turns: 4, global: true }
      },
      {
        name: "Guardian Angel (4 Turns)",
        instruction: "Choose another player as the target. For the next 4 turns, the first drink aimed at the target goes to you instead.",
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.GUARDIAN_ANGEL, turns: 4, needsTarget: true, allowSelf: false }
      },
      {
        name: "Nameless (4 Turns)",
        instruction: "Choose a player. For the next 4 turns, nobody may say their name. If you slip, drink 2.",
        effect: { type: EFFECT_TYPES.NAMELESS, turns: 4, needsTarget: true }
      },
      {
        name: "Meat Shield (4 Turns)",
        instruction: "Choose another player as the target. For the next 4 turns, whenever you would drink, the target drinks half, rounded up, and you drink the rest.",
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.MEAT_SHIELD, turns: 4, needsTarget: true, allowSelf: false }
      },
      {
        name: "Sidekick (6 Turns)",
        instruction: "Choose another player as the target. For the next 6 turns, whenever you give drinks, the target may give 1 too.",
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.SIDEKICK, turns: 6, needsTarget: true, allowSelf: false }
      },
      {
        name: "Left Hand Rule (6 Turns)",
        instruction: "For the next 6 turns, everyone drinks with their LEFT hand.",
        effect: { type: EFFECT_TYPES.LEFT_HAND, turns: 6 }
      },
      {
        name: "Witness Protection (10 Turns)",
        instruction: "For the next 10 turns, you are not allowed to say ANY names.",
        effect: { type: EFFECT_TYPES.NO_NAMES, turns: 10 }
      },
      {
        name: "Swear Jar (10 Turns)",
        instruction: "For the next 10 turns, the next person who swears drinks 4.",
        effect: { type: EFFECT_TYPES.NO_SWEARING, turns: 10 }
      },
      {
        name: "Touch Grass (10 Turns)",
        instruction: "For the next 10 turns, everyone keeps their phone away. The first player who touches their own phone drinks 2.",
        effect: { type: EFFECT_TYPES.NO_PHONE_TOUCH, turns: 10 }
      },
      {
        name: "Drink Buddy (6 Turns)",
        previousName: "Drink Buddy (Pick a Target)",
        instruction: "Choose a target (you may choose yourself). For the next 6 turns, the target drinks whenever you drink.",
        effect: { type: EFFECT_TYPES.DRINK_BUDDY, turns: 6, needsTarget: true }
      },
      {
        name: "Ditto Magnet (5 Turns)",
        previousName: "Ditto Magnet (Pick a Target)",
        instruction: "Pick a player (you may choose yourself). For the next 5 turns, if Ditto triggers for anyone, they take a Shot.",
        effect: { type: EFFECT_TYPES.DITTO_MAGNET, turns: 5, needsTarget: true }
      }
    ]
  },

  penaltyDeck: [
    makePenaltyCard("penalty_drink_3", "Drink 3", 3),
    makePenaltyCard("penalty_drink_4", "Drink 4", 4),
    makePenaltyCard("penalty_drink_5", "Drink 5", 5),
    makePenaltyCard("penalty_drink_6", "Drink 6", 6),
    makePenaltyCard("penalty_shot", "Shot", "Shot"),
    makePenaltyCard("penalty_shotgun", "Shotgun", "Shotgun")
  ],

  itemCards: [
    {
      id: "shield",
      type: "item",
      name: "Shield",
      setup: "Activate Shield from your inventory on your turn.",
      duration: "Until your next penalty",
      outcomes: [{ condition: "Your next penalty", who: "You", text: "Block the penalty" }]
    },
    {
      id: "reveal_free",
      type: "item",
      name: "Reveal Free",
      setup: "Use Reveal Free from your inventory on your turn.",
      outcomes: [
        { condition: "A Mystery card is hidden", text: "Reveal the Mystery card" },
        { condition: "No Mystery card is hidden", text: "Spend the item without revealing a card" }
      ]
    },
    {
      id: "mirror",
      type: "item",
      name: "Mirror",
      setup: "Use Mirror from your inventory on your turn.",
      outcomes: [{ text: "Spend Mirror and record its use" }]
    },
    {
      id: "immunity",
      type: "item",
      name: "Immunity",
      setup: "Use Immunity from your inventory at any time.",
      outcomes: [{ who: "You", text: "Spend Immunity and resolve it manually" }]
    },
    "Skip Turn"
  ],
};
