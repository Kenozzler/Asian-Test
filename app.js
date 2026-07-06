(function () {
  "use strict";

  const MIN_LEVEL = 1;
  const MAX_LEVEL = 15;

  const els = {
    setupView: document.getElementById("setupView"),
    setupForm: document.getElementById("setupForm"),
    subject: document.getElementById("subject"),
    difficulty: document.getElementById("difficulty"),
    difficultyValue: document.getElementById("difficultyValue"),
    theme: document.getElementById("theme"),
    showDifficulty: document.getElementById("showDifficulty"),
    quizView: document.getElementById("quizView"),
    quizSubject: document.getElementById("quizSubject"),
    questionNumber: document.getElementById("questionNumber"),
    difficultyBadge: document.getElementById("difficultyBadge"),
    timer: document.getElementById("timer"),
    topicTag: document.getElementById("topicTag"),
    questionType: document.getElementById("questionType"),
    questionPrompt: document.getElementById("questionPrompt"),
    answerArea: document.getElementById("answerArea"),
    inputError: document.getElementById("inputError"),
    submitAnswer: document.getElementById("submitAnswer"),
    skipQuestion: document.getElementById("skipQuestion"),
    feedbackPanel: document.getElementById("feedbackPanel"),
    feedbackTitle: document.getElementById("feedbackTitle"),
    feedbackStatus: document.getElementById("feedbackStatus"),
    feedbackSummary: document.getElementById("feedbackSummary"),
    feedbackSteps: document.getElementById("feedbackSteps"),
    nextQuestion: document.getElementById("nextQuestion"),
    calcDisplay: document.getElementById("calcDisplay"),
    calcGrid: document.getElementById("calcGrid"),
    clearCalc: document.getElementById("clearCalc"),
    scratchPaper: document.getElementById("scratchPaper"),
    clearScratch: document.getElementById("clearScratch"),
    resultsView: document.getElementById("resultsView"),
    resultsVerdict: document.getElementById("resultsVerdict"),
    scoreValue: document.getElementById("scoreValue"),
    accuracyValue: document.getElementById("accuracyValue"),
    timeValue: document.getElementById("timeValue"),
    strongTopics: document.getElementById("strongTopics"),
    weakTopics: document.getElementById("weakTopics"),
    recommendations: document.getElementById("recommendations"),
    restartQuiz: document.getElementById("restartQuiz")
  };

  const state = {
    subject: "Pre-Algebra",
    startDifficulty: 7,
    currentDifficulty: 7,
    showDifficulty: true,
    targetQuestions: 0,
    answeredMainQuestions: 0,
    reviewQueue: [],
    reviewingSkipped: false,
    currentQuestion: null,
    selectedChoice: null,
    answers: [],
    topicStats: {},
    timerId: null,
    startedAt: 0,
    elapsedMs: 0,
    locked: false
  };

  const scratch = {
    ctx: null,
    drawing: false,
    lastX: 0,
    lastY: 0
  };

  const calculators = ["7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "0", ".", "=", "+"];

  const strictCorrect = [
    "Acceptable. Now prove it again another way.",
    "Good. That is the standard expected.",
    "Correct. Do not get comfortable; consistency matters.",
    "Fine. The method holds up."
  ];

  const strictWrongOpeners = [
    "This answer is a full academic collapse in miniature.",
    "That response arrived empty-handed and still expected credit.",
    "Painful. The problem offered a staircase and this answer chose the window.",
    "No. The math did not betray you; this process abandoned its responsibilities.",
    "That was not a solution. That was panic wearing a math costume.",
    "This is the kind of work that makes the calculator ask to be left out of it.",
    "The answer failed so loudly the correct method had to leave the room.",
    "This submission has the confidence of a final answer and the accuracy of a rumor."
  ];

  const strictCorrectOpeners = [
    "Correct. Finally, the work is carrying its own weight.",
    "Acceptable. That answer can stay.",
    "Good. The method survived inspection.",
    "Correct. Do not celebrate like the next question retired."
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function pick(list) {
    return list[randInt(0, list.length - 1)];
  }

  function formatTime(ms) {
    const seconds = Math.floor(ms / 1000);
    const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
    const secs = String(seconds % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function quizLength(level) {
    if (level <= 1) return 50;
    if (level >= 15) return 10;
    const points = [
      [1, 50],
      [5, 36],
      [10, 18],
      [15, 10]
    ];
    for (let i = 0; i < points.length - 1; i += 1) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[i + 1];
      if (level >= x1 && level <= x2) {
        const ratio = (level - x1) / (x2 - x1);
        return Math.round(y1 + ratio * (y2 - y1));
      }
    }
    return 18;
  }

  function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y) {
      const temp = y;
      y = x % y;
      x = temp;
    }
    return x || 1;
  }

  function parseNumeric(input) {
    const raw = String(input).trim().toLowerCase();
    if (!raw) return null;
    if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
    const fraction = raw.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
    if (fraction && Number(fraction[2]) !== 0) {
      return Number(fraction[1]) / Number(fraction[2]);
    }
    return null;
  }

  function normalizeExpression(input) {
    return String(input)
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/\*/g, "")
      .replace(/\+\-/g, "-")
      .replace(/\-\-/g, "+");
  }

  function expressionsEquivalent(input, question) {
    const normalized = normalizeExpression(input);
    if (question.acceptedForms && question.acceptedForms.map(normalizeExpression).includes(normalized)) return true;
    if (!question.evaluator) return false;
    const userFn = makeLinearEvaluator(normalized);
    if (!userFn) return false;
    for (const x of [-3, -1, 0, 2, 5]) {
      if (Math.abs(userFn(x) - question.evaluator(x)) > 0.0001) return false;
    }
    return true;
  }

  function makeLinearEvaluator(expr) {
    const expanded = expr.replace(/(-?\d*)\(x([+-]\d+)\)/g, function (_, coef, constant) {
      const c = coef === "" || coef === "+" ? 1 : coef === "-" ? -1 : Number(coef);
      return `${c}x${c * Number(constant) >= 0 ? "+" : ""}${c * Number(constant)}`;
    });
    if (/^-?\d*x([+-]\d+)?$/.test(expanded)) {
      const match = expanded.match(/^(-?\d*)x([+-]\d+)?$/);
      const coefficient = match[1] === "" || match[1] === "+" ? 1 : match[1] === "-" ? -1 : Number(match[1]);
      const constant = match[2] ? Number(match[2]) : 0;
      return (x) => coefficient * x + constant;
    }
    if (/^-?\d+$/.test(expanded)) {
      const constant = Number(expanded);
      return () => constant;
    }
    return null;
  }

  function isCorrectAnswer(input, question) {
    if (question.kind === "numeric") {
      const value = parseNumeric(input);
      return value !== null && Math.abs(value - question.numericAnswer) < 0.0001;
    }
    if (question.kind === "text") {
      return normalizeExpression(input) === normalizeExpression(question.correctAnswer);
    }
    if (question.kind === "expression") {
      return expressionsEquivalent(input, question);
    }
    return false;
  }

  function makeNumericQuestion(subject, topic, difficulty, prompt, answer, steps, alternate, mistake) {
    const asMultipleChoice = Math.random() < 0.48;
    const question = {
      subject,
      topic,
      difficulty,
      type: asMultipleChoice ? "multiple" : "free",
      kind: "numeric",
      prompt,
      numericAnswer: answer,
      correctAnswer: String(answer),
      solutionSteps: steps,
      alternateMethod: alternate,
      commonMistake: mistake
    };
    if (asMultipleChoice) question.choices = makeChoices(answer);
    return question;
  }

  function makeChoices(answer) {
    const choices = new Set([String(cleanNumber(answer))]);
    let guard = 0;
    while (choices.size < 4 && guard < 30) {
      guard += 1;
      const offset = randInt(-7, 7) || 2;
      choices.add(String(cleanNumber(answer + offset)));
    }
    return Array.from(choices).sort(() => Math.random() - 0.5);
  }

  function cleanNumber(value) {
    return Number.isInteger(value) ? value : Number(value.toFixed(3));
  }

  function generateQuestion(subject, level) {
    const generators = {
      "Pre-Algebra": [preAlgebraArithmetic, preAlgebraFractions, preAlgebraIntegers],
      Algebra: [algebraLinearEquation, algebraExpressionEquivalence, algebraSlope],
      Geometry: [geometryArea, geometryAngles, geometryPythagorean],
      Trigonometry: [trigRatios, trigDegrees, trigIdentity],
      Calculus: [calculusDerivative, calculusLimit, calculusIntegral],
      Statistics: [statsMean, statsProbability, statsZScore]
    };
    return pick(generators[subject])(level);
  }

  function preAlgebraArithmetic(level) {
    const a = randInt(8, 12 + level * 3);
    const b = randInt(3, 8 + level);
    const c = randInt(2, 5 + Math.floor(level / 3));
    const answer = a + b * c;
    return makeNumericQuestion("Pre-Algebra", "Order of operations", level, `Evaluate ${a} + ${b} x ${c}.`, answer, [
      `Multiplication comes before addition: ${b} x ${c} = ${b * c}.`,
      `Then add ${a}: ${a} + ${b * c} = ${answer}.`
    ], `Group the product first: ${a} + (${b} x ${c}) = ${answer}.`, "Adding before multiplying gives the wrong structure.");
  }

  function preAlgebraFractions(level) {
    const den = pick([4, 6, 8, 10, 12]);
    const n1 = randInt(1, den - 2);
    const n2 = randInt(1, den - n1);
    const total = n1 + n2;
    const divisor = gcd(total, den);
    const answer = total / den;
    const pretty = divisor > 1 ? `${total / divisor}/${den / divisor}` : `${total}/${den}`;
    return makeNumericQuestion("Pre-Algebra", "Fractions", level, `Compute ${n1}/${den} + ${n2}/${den}. Give an equivalent value.`, answer, [
      `The denominators match, so add the numerators: ${n1} + ${n2} = ${total}.`,
      `The sum is ${total}/${den}, which simplifies to ${pretty}.`
    ], `You can also convert both fractions to decimals, add, then simplify back to ${pretty}.`, "Changing the denominator when it already matches is unnecessary and often creates errors.");
  }

  function preAlgebraIntegers(level) {
    const a = randInt(3, 8 + level);
    const b = randInt(2, 8 + level);
    const answer = -a + b;
    return makeNumericQuestion("Pre-Algebra", "Integer operations", level, `Evaluate -${a} + ${b}.`, answer, [
      `Compare the sizes: ${a} and ${b}.`,
      `${b} - ${a} = ${answer}. Keep the sign of the larger absolute value.`
    ], `Think of moving on a number line from -${a} to the right by ${b} steps.`, "Dropping the negative sign is a careless sign error.");
  }

  function algebraLinearEquation(level) {
    const x = randInt(-6, 9 + level);
    const a = randInt(2, 8);
    const b = randInt(-10, 12);
    const c = a * x + b;
    return makeNumericQuestion("Algebra", "Linear equations", level, `Solve for x: ${a}x ${signed(b)} = ${c}.`, x, [
      `Undo the constant: ${c} ${signed(-b)} = ${c - b}.`,
      `Now ${a}x = ${c - b}.`,
      `Divide by ${a}: x = ${x}.`
    ], `Substitute x = ${x}: ${a}(${x}) ${signed(b)} = ${c}, so it checks.`, "The usual error is moving the constant without changing its sign.");
  }

  function algebraExpressionEquivalence(level) {
    const a = randInt(2, 7);
    const b = randInt(2, 8);
    const constant = a * b;
    const prompt = `Write an equivalent expanded expression for ${a}(x + ${b}).`;
    return {
      subject: "Algebra",
      topic: "Equivalent expressions",
      difficulty: level,
      type: Math.random() < 0.35 ? "multiple" : "free",
      kind: "expression",
      prompt,
      correctAnswer: `${a}x + ${constant}`,
      acceptedForms: [`${a}x+${constant}`, `${a}(x+${b})`],
      evaluator: (x) => a * (x + b),
      choices: [`${a}x + ${constant}`, `${a}x + ${b}`, `${constant}x + ${a}`, `${a}x - ${constant}`].sort(() => Math.random() - 0.5),
      solutionSteps: [
        `Distribute ${a} to x: ${a} x x = ${a}x.`,
        `Distribute ${a} to ${b}: ${a} x ${b} = ${constant}.`,
        `The expanded expression is ${a}x + ${constant}.`
      ],
      alternateMethod: `Test a value like x = 1. Both ${a}(x + ${b}) and ${a}x + ${constant} give ${a * (1 + b)}.`,
      commonMistake: "Only multiplying the first term means you did not distribute to every term."
    };
  }

  function algebraSlope(level) {
    const x1 = randInt(-5, 3);
    const x2 = randInt(4, 10);
    const m = randInt(-4, 6) || 2;
    const y1 = randInt(-8, 8);
    const y2 = y1 + m * (x2 - x1);
    return makeNumericQuestion("Algebra", "Slope", level, `Find the slope through (${x1}, ${y1}) and (${x2}, ${y2}).`, m, [
      `Use slope = (y2 - y1) / (x2 - x1).`,
      `(${y2} - ${y1}) / (${x2} - ${x1}) = ${y2 - y1} / ${x2 - x1}.`,
      `Simplify to ${m}.`
    ], `Check by moving from the first point to the second: rise ${y2 - y1}, run ${x2 - x1}.`, "Reversing only one subtraction flips the sign.");
  }

  function geometryArea(level) {
    const width = randInt(4, 8 + level);
    const height = randInt(3, 7 + level);
    return makeNumericQuestion("Geometry", "Area", level, `Find the area of a rectangle with width ${width} and height ${height}.`, width * height, [
      `Rectangle area is width x height.`,
      `${width} x ${height} = ${width * height}.`
    ], `Count ${height} rows of ${width}; the total is still ${width * height}.`, "Using perimeter instead of area confuses boundary length with covered space.");
  }

  function geometryAngles(level) {
    const angle = randInt(25, 140);
    const answer = 180 - angle;
    return makeNumericQuestion("Geometry", "Supplementary angles", level, `Two supplementary angles include ${angle} degrees. Find the other angle.`, answer, [
      `Supplementary angles add to 180 degrees.`,
      `180 - ${angle} = ${answer}.`
    ], `Set x + ${angle} = 180, then solve x = ${answer}.`, "Using 90 degrees here would be complementary, not supplementary.");
  }

  function geometryPythagorean(level) {
    const triples = [[3, 4, 5], [5, 12, 13], [6, 8, 10], [8, 15, 17], [7, 24, 25]];
    const [a, b, c] = pick(triples);
    return makeNumericQuestion("Geometry", "Right triangles", level, `A right triangle has legs ${a} and ${b}. Find the hypotenuse.`, c, [
      `Use a^2 + b^2 = c^2.`,
      `${a}^2 + ${b}^2 = ${a * a + b * b}.`,
      `The square root is ${c}.`
    ], `Recognize the ${a}-${b}-${c} Pythagorean triple.`, "Adding the legs directly ignores the square relationship.");
  }

  function trigRatios(level) {
    const options = [
      ["sin", 30, 0.5, "opposite / hypotenuse"],
      ["cos", 60, 0.5, "adjacent / hypotenuse"],
      ["tan", 45, 1, "opposite / adjacent"]
    ];
    const [fn, deg, answer, ratio] = pick(options);
    return makeNumericQuestion("Trigonometry", "Basic trig ratios", level, `Evaluate ${fn}(${deg} degrees).`, answer, [
      `${fn} uses ${ratio}.`,
      `The special-angle value for ${fn}(${deg} degrees) is ${answer}.`
    ], `Use the standard special triangle instead of decimal guessing.`, "Mixing sine, cosine, and tangent ratios produces confident wrong answers.");
  }

  function trigDegrees(level) {
    const angle = pick([30, 45, 60, 90, 180]);
    const radians = { 30: Math.PI / 6, 45: Math.PI / 4, 60: Math.PI / 3, 90: Math.PI / 2, 180: Math.PI };
    return makeNumericQuestion("Trigonometry", "Radians", level, `Convert ${angle} degrees to radians. Use a decimal if needed.`, radians[angle], [
      `Multiply degrees by pi / 180.`,
      `${angle} x pi / 180 = ${cleanNumber(radians[angle])}.`
    ], `Reduce ${angle}/180 first, then attach pi.`, "Forgetting that 180 degrees equals pi radians breaks every conversion.");
  }

  function trigIdentity(level) {
    const value = pick([0, 0.25, 0.64, 1]);
    return makeNumericQuestion("Trigonometry", "Pythagorean identity", level, `If sin^2(theta) = ${value}, find cos^2(theta).`, 1 - value, [
      `Use sin^2(theta) + cos^2(theta) = 1.`,
      `cos^2(theta) = 1 - ${value} = ${cleanNumber(1 - value)}.`
    ], `This asks for cos squared, so no square root is needed.`, "Taking a square root answers a different question.");
  }

  function calculusDerivative(level) {
    const coefficient = randInt(2, 8);
    const power = randInt(2, 5);
    const newCoefficient = coefficient * power;
    return {
      subject: "Calculus",
      topic: "Power rule",
      difficulty: level,
      type: Math.random() < 0.45 ? "multiple" : "free",
      kind: "expression",
      prompt: `Differentiate f(x) = ${coefficient}x^${power}.`,
      correctAnswer: `${newCoefficient}x^${power - 1}`,
      acceptedForms: [`${newCoefficient}x^${power - 1}`],
      choices: [`${newCoefficient}x^${power - 1}`, `${coefficient}x^${power - 1}`, `${newCoefficient}x^${power}`, `${power}x^${coefficient - 1}`].sort(() => Math.random() - 0.5),
      solutionSteps: [
        `Bring the exponent ${power} down: ${power} x ${coefficient} = ${newCoefficient}.`,
        `Reduce the exponent by 1: ${power} - 1 = ${power - 1}.`,
        `The derivative is ${newCoefficient}x^${power - 1}.`
      ],
      alternateMethod: `Think of the coefficient and exponent as separate jobs: multiply first, then lower the power.`,
      commonMistake: "Leaving the exponent unchanged means you did not apply the power rule."
    };
  }

  function calculusLimit(level) {
    const a = randInt(-4, 6);
    const b = randInt(1, 8);
    const x = randInt(-3, 5);
    return makeNumericQuestion("Calculus", "Direct substitution limits", level, `Find lim x -> ${x} of (${a}x + ${b}).`, a * x + b, [
      `This linear function is continuous.`,
      `Substitute x = ${x}: ${a}(${x}) + ${b} = ${a * x + b}.`
    ], `Graphically, the line approaches the y-value ${a * x + b} at x = ${x}.`, "Treating every limit like an indeterminate form wastes time and creates errors.");
  }

  function calculusIntegral(level) {
    const coefficient = randInt(2, 8);
    const power = randInt(1, 4);
    const answerCoefficient = coefficient / (power + 1);
    return {
      subject: "Calculus",
      topic: "Basic antiderivatives",
      difficulty: level,
      type: "free",
      kind: "expression",
      prompt: `Give an antiderivative of ${coefficient}x^${power}. Omit + C.`,
      correctAnswer: `${cleanNumber(answerCoefficient)}x^${power + 1}`,
      acceptedForms: [`${cleanNumber(answerCoefficient)}x^${power + 1}`],
      solutionSteps: [
        `Increase the power by 1: ${power} + 1 = ${power + 1}.`,
        `Divide the coefficient by the new power: ${coefficient} / ${power + 1} = ${cleanNumber(answerCoefficient)}.`,
        `An antiderivative is ${cleanNumber(answerCoefficient)}x^${power + 1}.`
      ],
      alternateMethod: `Differentiate ${cleanNumber(answerCoefficient)}x^${power + 1}; it returns ${coefficient}x^${power}.`,
      commonMistake: "Multiplying by the new power instead of dividing reverses the rule."
    };
  }

  function statsMean(level) {
    const values = Array.from({ length: 4 }, () => randInt(4, 20 + level));
    const sum = values.reduce((a, b) => a + b, 0);
    return makeNumericQuestion("Statistics", "Mean", level, `Find the mean of ${values.join(", ")}.`, sum / values.length, [
      `Add the values: ${values.join(" + ")} = ${sum}.`,
      `Divide by ${values.length}: ${sum} / ${values.length} = ${cleanNumber(sum / values.length)}.`
    ], `Balance the values around the average; the center is ${cleanNumber(sum / values.length)}.`, "Dividing by the wrong count makes the average meaningless.");
  }

  function statsProbability(level) {
    const total = randInt(8, 16 + level);
    const favorable = randInt(1, total - 1);
    return makeNumericQuestion("Statistics", "Probability", level, `A bag has ${total} tiles and ${favorable} are red. What is P(red)?`, favorable / total, [
      `Probability = favorable outcomes / total outcomes.`,
      `That is ${favorable}/${total}, or ${cleanNumber(favorable / total)}.`
    ], `You can report an equivalent fraction or decimal.`, "Using total over favorable flips the probability.");
  }

  function statsZScore(level) {
    const mean = randInt(40, 80);
    const sd = pick([4, 5, 8, 10]);
    const z = randInt(-2, 2) || 1;
    const value = mean + z * sd;
    return makeNumericQuestion("Statistics", "Z-scores", level, `A value is ${value}, the mean is ${mean}, and the standard deviation is ${sd}. Find the z-score.`, z, [
      `Use z = (value - mean) / standard deviation.`,
      `(${value} - ${mean}) / ${sd} = ${value - mean} / ${sd} = ${z}.`
    ], `The value is ${Math.abs(z)} standard deviation(s) ${z >= 0 ? "above" : "below"} the mean.`, "Subtracting in the wrong order changes the interpretation.");
  }

  function signed(value) {
    return value < 0 ? `- ${Math.abs(value)}` : `+ ${value}`;
  }

  function startQuiz(event) {
    event.preventDefault();
    state.subject = els.subject.value;
    state.startDifficulty = Number(els.difficulty.value);
    state.currentDifficulty = state.startDifficulty;
    state.showDifficulty = els.showDifficulty.checked;
    state.targetQuestions = quizLength(state.startDifficulty);
    state.answeredMainQuestions = 0;
    state.reviewQueue = [];
    state.reviewingSkipped = false;
    state.answers = [];
    state.topicStats = {};
    state.startedAt = Date.now();
    state.elapsedMs = 0;
    state.locked = false;
    setTheme(els.theme.value);
    els.setupView.classList.add("hidden");
    els.resultsView.classList.add("hidden");
    els.quizView.classList.remove("hidden");
    els.quizSubject.textContent = state.subject;
    els.difficultyBadge.classList.toggle("hidden", !state.showDifficulty);
    startTimer();
    nextFreshQuestion();
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.timerId = setInterval(() => {
      state.elapsedMs = Date.now() - state.startedAt;
      els.timer.textContent = formatTime(state.elapsedMs);
    }, 500);
  }

  function nextFreshQuestion() {
    state.locked = false;
    state.selectedChoice = null;
    els.feedbackPanel.classList.add("hidden");
    els.inputError.textContent = "";
    const needsReview = state.answeredMainQuestions >= state.targetQuestions && state.reviewQueue.length > 0;
    if (needsReview) {
      state.reviewingSkipped = true;
      state.currentQuestion = state.reviewQueue.shift();
    } else if (state.answeredMainQuestions >= state.targetQuestions) {
      showResults();
      return;
    } else {
      state.reviewingSkipped = false;
      state.currentQuestion = generateQuestion(state.subject, state.currentDifficulty);
    }
    renderQuestion();
  }

  function renderQuestion() {
    const q = state.currentQuestion;
    els.submitAnswer.disabled = false;
    els.skipQuestion.disabled = false;
    const shownNumber = state.reviewingSkipped ? `Question ${state.answeredMainQuestions + 1} review` : `Question ${state.answeredMainQuestions + 1}`;
    els.questionNumber.textContent = shownNumber;
    els.difficultyBadge.textContent = `Level ${state.currentDifficulty}`;
    els.topicTag.textContent = q.topic;
    els.questionType.textContent = q.type === "multiple" ? "Multiple choice" : "Free response";
    els.questionPrompt.textContent = q.prompt;
    els.answerArea.innerHTML = "";
    if (q.type === "multiple") {
      q.choices.forEach((choice) => {
        const button = document.createElement("button");
        button.className = "choice-button";
        button.type = "button";
        button.textContent = choice;
        button.addEventListener("click", () => {
          state.selectedChoice = choice;
          document.querySelectorAll(".choice-button").forEach((node) => node.classList.remove("selected"));
          button.classList.add("selected");
        });
        els.answerArea.appendChild(button);
      });
    } else {
      const input = document.createElement("input");
      input.className = "free-response";
      input.id = "freeResponse";
      input.type = "text";
      input.autocomplete = "off";
      input.placeholder = "Enter an equivalent answer";
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") submitCurrentAnswer();
      });
      els.answerArea.appendChild(input);
      input.focus();
    }
  }

  function submitCurrentAnswer() {
    if (state.locked) return;
    const q = state.currentQuestion;
    const answer = q.type === "multiple" ? state.selectedChoice : document.getElementById("freeResponse").value;
    if (!answer) {
      els.inputError.textContent = "Answer the question. Blank work earns blank credit.";
      return;
    }
    const correct = isCorrectAnswer(answer, q);
    state.locked = true;
    lockAnswerControls();
    if (!state.reviewingSkipped) state.answeredMainQuestions += 1;
    recordAnswer(q, answer, correct, false);
    state.currentDifficulty = clamp(state.currentDifficulty + (correct ? 1 : -1), MIN_LEVEL, MAX_LEVEL);
    showFeedback(correct, answer);
  }

  function skipCurrentQuestion() {
    if (state.locked) return;
    state.locked = true;
    lockAnswerControls();
    if (!state.reviewingSkipped) {
      state.reviewQueue.push(state.currentQuestion);
      state.answeredMainQuestions += 1;
    }
    recordAnswer(state.currentQuestion, "Skipped", false, true);
    state.currentDifficulty = clamp(state.currentDifficulty - 1, MIN_LEVEL, MAX_LEVEL);
    showFeedback(false, "Skipped");
  }

  function lockAnswerControls() {
    els.submitAnswer.disabled = true;
    els.skipQuestion.disabled = true;
    document.querySelectorAll(".choice-button").forEach((button) => {
      button.disabled = true;
    });
    const input = document.getElementById("freeResponse");
    if (input) input.disabled = true;
  }

  function recordAnswer(question, answer, correct, skipped) {
    state.answers.push({ question, answer, correct, skipped, review: state.reviewingSkipped });
    if (!state.topicStats[question.topic]) state.topicStats[question.topic] = { correct: 0, total: 0 };
    state.topicStats[question.topic].total += 1;
    if (correct) state.topicStats[question.topic].correct += 1;
  }

  function feedbackTitle(correct) {
    return correct ? pick(strictCorrectOpeners) : pick(strictWrongOpeners);
  }

  function wrongFeedbackSummary(question, answer) {
    if (answer === "Skipped") {
      return [
        "You skipped it. The problem is not gone; it is waiting at the end like unfinished homework on the kitchen table.",
        `What went wrong: ${question.commonMistake}`,
        "When it comes back, write the rule first. Do not freestyle."
      ].join(" ");
    }

    const critiques = [
      `Your answer "${answer}" is not acceptable. It is not close enough to borrow confidence from the correct answer.`,
      `The submitted answer "${answer}" is a warning siren with digits attached.`,
      `"${answer}" does not survive even a basic check. Let that sting, then fix the habit that produced it.`,
      `Your answer "${answer}" is what happens when speed tries to impersonate understanding and gets caught immediately.`,
      `"${answer}" is the mathematical equivalent of turning in a blank stare.`,
      `The answer "${answer}" did not just miss; it missed with paperwork.`
    ];
    const topicPressure = {
      "Order of operations": "Order of operations is not decoration. If you ignore it, the whole answer collapses.",
      Fractions: "Fractions punish sloppy equivalence. Same value matters more than same-looking symbols.",
      "Integer operations": "Sign errors are small marks with large consequences. Respect them.",
      "Linear equations": "Equations demand balance. Move one term carelessly and the whole argument tips over.",
      "Equivalent expressions": "Distribution is all-or-nothing. Multiplying only the convenient piece is not algebra.",
      Slope: "Slope is rise over run. Mixed-up subtraction turns direction into nonsense.",
      Area: "Area is covered space. Perimeter thinking does not belong here.",
      "Supplementary angles": "The vocabulary matters. Ninety and one-eighty are not interchangeable.",
      "Right triangles": "The Pythagorean theorem uses squares. Adding sides directly is wishful thinking.",
      "Basic trig ratios": "Trig ratios are definitions. Guessing sine, cosine, or tangent is how wrong answers dress up.",
      Radians: "Radians are conversions, not vibes. Use pi over 180 and reduce cleanly.",
      "Pythagorean identity": "Identity problems reward structure. Random square roots do not.",
      "Power rule": "The power rule has two jobs. You skipped at least one of them.",
      "Direct substitution limits": "Do not manufacture drama. If substitution works, use it.",
      "Basic antiderivatives": "Antiderivatives reverse derivatives. Multiplying when you should divide is not a small mistake.",
      Mean: "An average needs a total and a count. Forget either one and the result is fiction.",
      Probability: "Probability is favorable over total. Flip it and the meaning flips too.",
      "Z-scores": "A z-score measures distance from the mean. Wrong order, wrong story."
    };

    return [
      pick(critiques),
      topicPressure[question.topic] || "The rule was available. The work did not use it properly.",
      `Why it happened: ${question.commonMistake}`,
      "Fix the process before you try to fix the answer. The answer is only the receipt; the bad purchase happened in the steps."
    ].join(" ");
  }

  function correctFeedbackSummary(question, answer) {
    const approvals = [
      `Your answer "${answer}" is accepted. That is the minimum standard.`,
      `"${answer}" works. Good; the answer did not embarrass the method.`,
      `Accepted: "${answer}". Keep the same discipline on the next one.`,
      `Correct with "${answer}". Now prove you can repeat it under pressure.`
    ];
    return `${pick(approvals)} Alternate method: ${question.alternateMethod}`;
  }

  function showFeedback(correct, answer) {
    const q = state.currentQuestion;
    els.feedbackPanel.classList.remove("hidden");
    els.feedbackTitle.textContent = feedbackTitle(correct);
    els.feedbackStatus.textContent = correct ? "Correct" : "Needs correction";
    els.feedbackSummary.textContent = correct ? correctFeedbackSummary(q, answer) : wrongFeedbackSummary(q, answer);
    els.feedbackSteps.innerHTML = "";
    q.solutionSteps.forEach((step) => {
      const li = document.createElement("li");
      li.textContent = step;
      els.feedbackSteps.appendChild(li);
    });
  }

  function showResults() {
    clearInterval(state.timerId);
    state.elapsedMs = Date.now() - state.startedAt;
    els.quizView.classList.add("hidden");
    els.resultsView.classList.remove("hidden");
    const graded = state.answers.filter((entry) => !entry.skipped || entry.review);
    const correctCount = graded.filter((entry) => entry.correct).length;
    const total = graded.length;
    const accuracy = total ? Math.round((correctCount / total) * 100) : 0;
    els.scoreValue.textContent = `${correctCount} / ${total}`;
    els.accuracyValue.textContent = `${accuracy}%`;
    els.timeValue.textContent = formatTime(state.elapsedMs);
    els.resultsVerdict.textContent = verdictText(accuracy);
    renderTopicLists();
    renderRecommendations();
  }

  function verdictText(accuracy) {
    if (accuracy >= 90) return "Strong work. Now maintain it when the questions stop being friendly.";
    if (accuracy >= 75) return "Decent, but not finished. The weak topics need deliberate practice.";
    if (accuracy >= 55) return "Uneven. You know pieces, but careless gaps are costing you.";
    return "This needs repair. Start with fundamentals and show every step until accuracy improves.";
  }

  function sortedTopics() {
    return Object.entries(state.topicStats)
      .map(([topic, stats]) => ({ topic, ...stats, accuracy: stats.correct / stats.total }))
      .sort((a, b) => b.accuracy - a.accuracy || b.total - a.total);
  }

  function renderTopicLists() {
    const topics = sortedTopics();
    const strong = topics.slice(0, 3);
    const weak = topics.slice(-3).reverse();
    fillList(els.strongTopics, strong, "No strong topic yet. Practice more.");
    fillList(els.weakTopics, weak, "No weak topic found. That is rare. Keep proving it.");
  }

  function fillList(element, topics, fallback) {
    element.innerHTML = "";
    if (!topics.length) {
      const li = document.createElement("li");
      li.textContent = fallback;
      element.appendChild(li);
      return;
    }
    topics.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = `${item.topic}: ${item.correct}/${item.total}`;
      element.appendChild(li);
    });
  }

  function renderRecommendations() {
    const weak = sortedTopics().slice(-3).reverse();
    els.recommendations.innerHTML = "";
    if (!weak.length) {
      const div = document.createElement("div");
      div.className = "recommendation-item";
      div.innerHTML = "<strong>Complete more questions.</strong><p>There is not enough evidence yet. More work, less guessing.</p>";
      els.recommendations.appendChild(div);
      return;
    }
    weak.forEach((item) => {
      const div = document.createElement("div");
      div.className = "recommendation-item";
      div.innerHTML = `<strong>${item.topic}</strong><p>${recommendationFor(item.topic)} Accuracy: ${Math.round(item.accuracy * 100)}%. Practice this next until the steps are automatic and justified.</p>`;
      els.recommendations.appendChild(div);
    });
  }

  function recommendationFor(topic) {
    const map = {
      "Order of operations": "You must respect operation priority. The common mistake is rushing left to right without structure.",
      Fractions: "Equivalent forms matter because later algebra uses the same idea. Practice simplifying and converting without changing value.",
      "Integer operations": "Sign discipline is non-negotiable. Practice number-line movement and absolute value comparisons.",
      "Linear equations": "Solving equations is balance. Practice inverse operations and write each sign change.",
      "Equivalent expressions": "Distribution errors spread through entire solutions. Practice expanding and checking with substitution.",
      Slope: "Slope measures rate of change. Practice rise over run and keep subtraction order consistent.",
      Area: "Area measures covered space, not edge length. Practice choosing the correct formula before calculating.",
      "Supplementary angles": "Angle relationships are vocabulary plus equation setup. Practice identifying 90 versus 180 degree relationships.",
      "Right triangles": "The Pythagorean theorem uses squares. Practice setting up the equation before taking roots.",
      "Basic trig ratios": "Trig ratios are definitions. Practice matching sine, cosine, and tangent to triangle sides.",
      Radians: "Radians connect angle measure to pi. Practice converting through degrees x pi / 180.",
      "Pythagorean identity": "Identity work requires exact structure. Practice rearranging before plugging in values.",
      "Power rule": "The exponent controls the derivative. Practice multiply down, then subtract one.",
      "Direct substitution limits": "Continuity lets you substitute directly. Practice checking structure before overcomplicating.",
      "Basic antiderivatives": "Integration reverses differentiation. Practice increasing powers and dividing by the new exponent.",
      Mean: "Averages require total and count. Practice writing both before dividing.",
      Probability: "Probability is favorable over total. Practice identifying the sample space first.",
      "Z-scores": "Z-scores measure distance from the mean. Practice subtracting mean first, then dividing."
    };
    return map[topic] || "Review the definition, write the rule, and practice until the same mistake stops appearing.";
  }

  function setTheme(theme) {
    document.body.classList.remove("theme-graph", "theme-contrast");
    if (theme === "graph") document.body.classList.add("theme-graph");
    if (theme === "contrast") document.body.classList.add("theme-contrast");
  }

  function resizeScratchCanvas() {
    const canvas = els.scratchPaper;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * scale));
    const height = Math.max(1, Math.round(rect.height * scale));
    if (canvas.width !== width || canvas.height !== height) {
      const previous = document.createElement("canvas");
      previous.width = canvas.width;
      previous.height = canvas.height;
      previous.getContext("2d").drawImage(canvas, 0, 0);
      canvas.width = width;
      canvas.height = height;
      scratch.ctx = canvas.getContext("2d");
      scratch.ctx.lineCap = "round";
      scratch.ctx.lineJoin = "round";
      scratch.ctx.strokeStyle = "#17324a";
      scratch.ctx.lineWidth = 2.2 * scale;
      if (previous.width && previous.height) {
        scratch.ctx.drawImage(previous, 0, 0, width, height);
      }
    }
  }

  function scratchPoint(event) {
    const canvas = els.scratchPaper;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY
    };
  }

  function startScratchDraw(event) {
    resizeScratchCanvas();
    const point = scratchPoint(event);
    scratch.drawing = true;
    scratch.lastX = point.x;
    scratch.lastY = point.y;
    els.scratchPaper.setPointerCapture(event.pointerId);
  }

  function drawScratch(event) {
    if (!scratch.drawing || !scratch.ctx) return;
    const point = scratchPoint(event);
    scratch.ctx.beginPath();
    scratch.ctx.moveTo(scratch.lastX, scratch.lastY);
    scratch.ctx.lineTo(point.x, point.y);
    scratch.ctx.stroke();
    scratch.lastX = point.x;
    scratch.lastY = point.y;
  }

  function stopScratchDraw(event) {
    if (event && els.scratchPaper.hasPointerCapture(event.pointerId)) {
      els.scratchPaper.releasePointerCapture(event.pointerId);
    }
    scratch.drawing = false;
  }

  function clearScratchPaper() {
    resizeScratchCanvas();
    if (scratch.ctx) scratch.ctx.clearRect(0, 0, els.scratchPaper.width, els.scratchPaper.height);
  }

  function initScratchPaper() {
    resizeScratchCanvas();
    els.scratchPaper.addEventListener("pointerdown", startScratchDraw);
    els.scratchPaper.addEventListener("pointermove", drawScratch);
    els.scratchPaper.addEventListener("pointerup", stopScratchDraw);
    els.scratchPaper.addEventListener("pointercancel", stopScratchDraw);
    window.addEventListener("resize", resizeScratchCanvas);
  }

  function initCalculator() {
    calculators.forEach((key) => {
      const button = document.createElement("button");
      button.className = "calc-key";
      button.type = "button";
      button.textContent = key;
      button.addEventListener("click", () => pressCalc(key));
      els.calcGrid.appendChild(button);
    });
  }

  function pressCalc(key) {
    if (key === "=") {
      try {
        if (!/^[\d+\-*/.() ]+$/.test(els.calcDisplay.value)) throw new Error("bad");
        els.calcDisplay.value = String(cleanNumber(Function(`"use strict"; return (${els.calcDisplay.value})`)()));
      } catch (_) {
        els.calcDisplay.value = "Error";
      }
      return;
    }
    if (els.calcDisplay.value === "Error") els.calcDisplay.value = "";
    els.calcDisplay.value += key;
  }

  els.difficulty.addEventListener("input", () => {
    els.difficultyValue.textContent = els.difficulty.value;
  });
  els.theme.addEventListener("change", () => setTheme(els.theme.value));
  els.setupForm.addEventListener("submit", startQuiz);
  els.submitAnswer.addEventListener("click", submitCurrentAnswer);
  els.skipQuestion.addEventListener("click", skipCurrentQuestion);
  els.nextQuestion.addEventListener("click", nextFreshQuestion);
  els.clearCalc.addEventListener("click", () => {
    els.calcDisplay.value = "";
  });
  els.clearScratch.addEventListener("click", () => {
    clearScratchPaper();
  });
  els.restartQuiz.addEventListener("click", () => {
    els.resultsView.classList.add("hidden");
    els.setupView.classList.remove("hidden");
  });

  initCalculator();
  initScratchPaper();
  setTheme("focus");
  window.ExactPractice = { quizLength, parseNumeric, normalizeExpression, isCorrectAnswer, generateQuestion };
})();
