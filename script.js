const partInputs = document.querySelectorAll('.part')
const wholeInputs = document.querySelectorAll('.whole')
const percentInputs = document.querySelectorAll('.percent')

const oldValueInput = document.getElementById('old-value')
const newValueInput = document.getElementById('new-value')

const percentageChangeResult = document.querySelector('.percentageChangeResult')

const decimalPlacesInput = document.querySelector('#decimalPlaces')
const showFormulasCheckbox = document.querySelector('#show-formulas')
const resetButton = document.querySelector('#reset-button')

let part = Number.isFinite(parseNumericValue(partInputs[0].value)) ? parseNumericValue(partInputs[0].value) : NaN
let whole = Number.isFinite(parseNumericValue(wholeInputs[0].value)) ? parseNumericValue(wholeInputs[0].value) : NaN
let percent = Number.isFinite(parseNumericValue(percentInputs[0].value)) ? parseNumericValue(percentInputs[0].value) : NaN

let oldValue = Number.isFinite(parseNumericValue(oldValueInput.value)) ? parseNumericValue(oldValueInput.value) : NaN
let newValue = Number.isFinite(parseNumericValue(newValueInput.value)) ? parseNumericValue(newValueInput.value) : NaN

let percentageChange = Number.isFinite(parseNumericValue(percentageChangeResult.textContent.replace('%', '')))
    ? parseNumericValue(percentageChangeResult.textContent.replace('%', ''))
    : NaN

// toFixed() throws for fewer than 0 or more than 100 digits, and typing can go past the input's min and max, so the
// value is kept to a whole number from 0 to 15 (the input's range), and is 2 when the box is empty or not a number.
function readDecimalPlaces() {
    const value = parseNumericValue(decimalPlacesInput.value)
    return Number.isFinite(value) ? Math.min(15, Math.max(0, Math.trunc(value))) : 2
}

let decimalPlaces = readDecimalPlaces()

function toggleFormulaVisibility() {
    const formulaElements = document.querySelectorAll('.formula')
    const showFormula = showFormulasCheckbox.checked

    // The formulas start hidden in the HTML, so they do not flash on screen before this runs.
    formulaElements.forEach((formula) => {
        formula.hidden = !showFormula
    })
}

function resetCalculator() {
    part = NaN
    whole = NaN
    percent = NaN

    oldValue = NaN
    newValue = NaN

    percentageChange = NaN
}

// Takes off the specks that binary arithmetic leaves: 7.000000000000001 is 7. Adding 0 turns -0 into 0.
function tidy(value) {
    return Number.isInteger(value) ? value + 0 : Number(value.toPrecision(15)) + 0
}

// Subtracting uncovers larger specks (1.1 - 1 is 0.10000000000000009), so the answer is only kept to as many decimal
// places as the larger number is exact to.
function subtract(a, b) {
    const larger = Math.max(Math.abs(a), Math.abs(b))
    const places = larger === 0 ? 0 : 14 - Math.floor(Math.log10(larger))
    return Number((a - b).toFixed(Math.min(100, Math.max(0, places)))) + 0
}

// Reads a number as String(number) writes it ("1.234", "-0.5", "1e+21"), or NaN. Links hold numbers in this form
// whatever the browser's language, so they are read with this, not parseNumericValue ("1.234" is 1234 in German).
function parsePlainNumber(text) {
    const value = text.trim()
    return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(value) ? Number(value) : NaN
}

function restoreStateFromUrl() {
    // Older links have the numbers after a "?" instead of a "#".
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search)

    const restoredPart = params.get('p')
    const restoredWhole = params.get('w')
    const restoredPercent = params.get('pc')
    const restoredOldValue = params.get('o')
    const restoredNewValue = params.get('n')

    if (restoredPart !== null) {
        part = parsePlainNumber(restoredPart)
    }
    if (restoredWhole !== null) {
        whole = parsePlainNumber(restoredWhole)
    }
    if (restoredPercent !== null) {
        percent = parsePlainNumber(restoredPercent)
    }
    if (restoredOldValue !== null) {
        oldValue = parsePlainNumber(restoredOldValue)
    }
    if (restoredNewValue !== null) {
        newValue = parsePlainNumber(restoredNewValue)
    }
}

// The numbers go after a "#", which browsers never send to a server, so they stay out of the visitor count.
function updateUrlFromState() {
    const url = new URL(window.location.href)
    for (const name of ['p', 'w', 'pc', 'o', 'n']) {
        url.searchParams.delete(name) // from an older link
    }
    const params = new URLSearchParams()

    if (Number.isFinite(part)) {
        params.set('p', String(part))
    }

    if (Number.isFinite(whole)) {
        params.set('w', String(whole))
    }

    if (Number.isFinite(percent)) {
        params.set('pc', String(percent))
    }

    if (Number.isFinite(oldValue)) {
        params.set('o', String(oldValue))
    }

    if (Number.isFinite(newValue)) {
        params.set('n', String(newValue))
    }

    url.hash = params.toString()
    window.history.replaceState({}, '', url.toString())
}

// The decimal separator of the browser's language: "." in English, "," in much of Europe. A phone's decimal keypad
// shows the separator of the phone's region, so "12,5" has to be read as 12.5.
function getBrowserLanguage() {
    return (navigator.languages && navigator.languages[0]) || navigator.language
}

function getLocaleDecimalSeparator() {
    try {
        const part = new Intl.NumberFormat(getBrowserLanguage()).formatToParts(1.5).find(({ type }) => type === 'decimal')
        return part ? part.value : '.'
    } catch (error) {
        return '.'
    }
}

function isGroupedInThousands(value, separator) {
    return new RegExp(`^[-+]?\\d{1,3}(\\${separator}\\d{3})+$`).test(value)
}

// Turns typed text into the form Number.parseFloat reads ("1234.5"). When both "," and "." appear, the last one is
// the decimal separator ("1,234.5", "1.234,5"). When only one kind appears, it groups thousands if it does so in the
// browser's language and the text is grouped in threes ("1,000" in English, "1.000" in German); otherwise a single
// one is the decimal separator ("12,5", "12.5").
function normalizeNumberText(text) {
    const value = text.trim().replace(/[\s\u00a0\u202f]/g, '').replace(/\u2212/g, '-').replace(/%$/, '')
    const lastComma = value.lastIndexOf(',')
    const lastDot = value.lastIndexOf('.')

    if (lastComma !== -1 && lastDot !== -1) {
        return lastComma > lastDot
            ? value.replace(/\./g, '').replace(',', '.')
            : value.replace(/,/g, '')
    }

    const decimalSeparator = getLocaleDecimalSeparator()
    if (lastComma !== -1) {
        if (decimalSeparator !== ',' && isGroupedInThousands(value, ',')) {
            return value.replace(/,/g, '')
        }
        return value.indexOf(',') === lastComma ? value.replace(',', '.') : value
    }
    if (lastDot !== -1 && decimalSeparator === ',' && isGroupedInThousands(value, '.')) {
        return value.replace(/\./g, '')
    }
    return value
}

function parseNumericValue(rawValue) {
    const value = normalizeNumberText(rawValue)
    if (value === '') {
        return NaN
    }

    // The whole text must be a number: "12abc" or "1,2,3" is not read as 12 or 1.
    return parsePlainNumber(value)
}

// Marks a box whose text is not a number, so it is shown and announced as invalid. An empty box is not invalid, nor is
// one with only a sign or a decimal separator so far, as that is how "-5" and ".5" begin.
function markValidity(input) {
    const started = !/^[-+\u2212]?[.,]?$/.test(input.value.trim())
    const invalid = started && Number.isNaN(parseNumericValue(input.value))
    input.setAttribute('aria-invalid', invalid ? 'true' : 'false')
}

// Whole numbers without decimals, others to the chosen decimal places, in the browser's language ("1,234.5" in
// English, "1.234,5" in German). A number too small for those decimal places would show as "0.00", as if it were
// zero, so it keeps its first two significant digits instead ("0.00005"). Boxes get no thousands separators, so the
// text stays easy to edit; parseNumericValue reads both forms back.
function formatNumber(rawValue, useGrouping) {
    let value = tidy(rawValue)
    const digits = value % 1 === 0 ? 0 : decimalPlaces
    if (decimalPlaces === 0 && Math.abs(value) < 0.5) {
        value = 0 // not "-0"
    }
    const roundsToZero = digits > 0 && Number(value.toFixed(digits)) === 0
    try {
        if (roundsToZero) {
            return value.toLocaleString(getBrowserLanguage(), { maximumSignificantDigits: 2, useGrouping })
        }
        return value.toLocaleString(getBrowserLanguage(), {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
            useGrouping,
        })
    } catch (error) {
        return value.toFixed(digits)
    }
}

function syncInputGroup(inputs, value, skipInput = null) {
    const displayValue = Number.isFinite(value) ? formatNumber(value, false) : ''

    inputs.forEach((input) => {
        if (input !== skipInput) {
            input.value = displayValue
            markValidity(input)
        }
    })
}

function getInputForRow(inputs, row) {
    return Array.from(inputs).find((input) => Number.parseInt(input.dataset.row, 10) === row) || null
}

function toIntOrFixed(value) {
    if (!Number.isFinite(value)) {
        return '???'
    }
    return formatNumber(value, true)
}

// Writes a result only when it has changed. The answers are live regions, and rewriting the same text can make a
// screen reader announce every answer again on each key press.
function setText(selector, text) {
    document.querySelectorAll(selector).forEach((element) => {
        if (element.textContent !== text) {
            element.textContent = text
        }
    })
}

function renderResults() {
    setText('.partResult', toIntOrFixed(part))
    setText('.percentResult', toIntOrFixed(percent) + "%")
    setText('.wholeResult', toIntOrFixed(whole))
    setText('.percentageChangeResult', toIntOrFixed(percentageChange) + "%")

    setText('.numeratorPart', toIntOrFixed(part))
    setText('.denominatorWhole', toIntOrFixed(whole))
    setText('.numeratorPercent', toIntOrFixed(percent))

    setText('.numeratorChange', toIntOrFixed(newValue) + " - " + toIntOrFixed(oldValue))

    setText('.denominatorOld', "|" + toIntOrFixed(oldValue) + "|")

    setText('.numeratorPercentChange', toIntOrFixed(percentageChange))

    // The 100 squares stand for the larger of the whole and the part. Usually that is the whole, with the part shaded
    // inside it and the rest left over. When the part is over 100%, it is the part: the whole takes its share of the
    // squares, and the striped ones are the amount over. Nothing is shaded until all three numbers are known.
    const known = Number.isFinite(part) && Number.isFinite(whole) && Number.isFinite(percent)
    const over = known && tidy(percent) > 100
    const shaded = !known ? 0 : over ? 100 * 100 / percent : Math.max(0, percent)
    document.querySelector('.squares').classList.toggle('over', over)

    // A share that is not a whole number of squares shades only some of its last square's width.
    let shadedPath = ''
    for (let i = 0; i < shaded; i++) {
        const width = 9 * Math.min(1, shaded - i)
        shadedPath += `M${i % 10 * 10} ${Math.floor(i / 10) * 10}h${width}v9h${-width}z`
    }
    document.querySelector('.shadedSquares').setAttribute('d', shadedPath)

    // The two labels share the height of the squares as the numbers do, so each sits beside its own squares.
    document.querySelector('.squaresFirst').style.flexGrow = known ? shaded : 50
    document.querySelector('.squaresSecond').style.flexGrow = known ? 100 - shaded : 50

    const partLabel = ['Part', part, percent]
    const wholeLabel = ['Whole', whole, 100]
    const labels = over
        ? { first: wholeLabel, second: ['Over', subtract(part, whole), subtract(percent, 100)], total: partLabel }
        : { first: partLabel, second: ['Rest', known ? subtract(whole, part) : NaN, known ? subtract(100, percent) : NaN], total: wholeLabel }
    Object.entries(labels).forEach(([place, [name, value, share]]) => {
        setText(`.${place}Name`, name)
        setText(`.${place}Value`, toIntOrFixed(value))
        setText(`.${place}Percent`, toIntOrFixed(share) + "%")
    })

    let note = 'Each square is 1% of the whole.'
    if (over) {
        note = 'Each square is 1% of the part.'
    } else if (known && percent < 0) {
        note = 'Below zero, so no squares are shaded.'
    }
    setText('.squaresNote', note)

    // Where a question has no answer for a reason other than an empty box, the reason is shown in the answer's place.
    const reasons = [
        '',
        Number.isFinite(part) && whole === 0 && Number.isNaN(percent) ? "The whole can't be 0 here" : '',
        Number.isFinite(part) && percent === 0 && Number.isNaN(whole) ? "The percent can't be 0 here" : '',
        oldValue === 0 && Number.isFinite(newValue) ? "There's no percentage change from 0" : '',
    ]
    reasons.forEach((reason, row) => {
        const invalidInput = document.querySelector(`[data-row="${row}"][aria-invalid="true"]`)
        const problem = invalidInput ? `"${invalidInput.value.trim()}" isn't a number` : reason
        const element = document.getElementById(`problem-${row}`)
        setText(`#problem-${row}`, problem)
        element.hidden = problem === ''
        element.parentElement.querySelector('.answer').hidden = problem !== ''
    })
}

// When a row is edited and its inputs no longer give an answer (an input is cleared, or the divisor is 0), the old
// answer is cleared rather than left showing. Recalculating every row (-1: on load, or when the decimal places change)
// works out whichever of the three numbers is missing, and leaves values it cannot work out alone, so a value restored
// from the link is not lost.
function calculateFrom(row) {
    if (row === 0 || row === -1) {
        if (Number.isFinite(whole) && Number.isFinite(percent)) {
            part = whole * percent / 100
        } else if (row === 0) {
            part = NaN
        } else if (Number.isFinite(part) && Number.isFinite(whole) && whole !== 0) {
            percent = 100 * part / whole
        } else if (Number.isFinite(part) && Number.isFinite(percent) && percent !== 0) {
            whole = part * 100 / percent
        }
    } else if (row === 1) {
        if (Number.isFinite(part) && Number.isFinite(whole) && whole !== 0) {
            percent = 100 * part / whole
        } else {
            percent = NaN
        }
    } else if (row === 2) {
        if (Number.isFinite(part) && Number.isFinite(percent) && percent !== 0) {
            whole = part * 100 / percent
        } else {
            whole = NaN
        }
    }
    if (row === 3 || row === -1) {
        if (Number.isFinite(oldValue) && Number.isFinite(newValue) && oldValue !== 0) {
            percentageChange = 100 * subtract(newValue, oldValue) / Math.abs(oldValue)
        } else {
            percentageChange = NaN
        }
    }
}

function updateAll(activeInput = null) {
    const editedRow = activeInput ? Number.parseInt(activeInput.dataset.row, 10) : null

    const partSkipInput = editedRow !== null ? getInputForRow(partInputs, editedRow) : null
    const wholeSkipInput = editedRow !== null ? getInputForRow(wholeInputs, editedRow) : null
    const percentSkipInput = editedRow !== null ? getInputForRow(percentInputs, editedRow) : null

    const oldValueSkipInput = editedRow === 3 ? oldValueInput : null
    const newValueSkipInput = editedRow === 3 ? newValueInput : null

    calculateFrom(editedRow !== null ? editedRow : -1) //-1 is all rows

    syncInputGroup(partInputs, part, partSkipInput)
    syncInputGroup(wholeInputs, whole, wholeSkipInput)
    syncInputGroup(percentInputs, percent, percentSkipInput)

    syncInputGroup([oldValueInput], oldValue, oldValueSkipInput)
    syncInputGroup([newValueInput], newValue, newValueSkipInput)

    renderResults()
    updateUrlFromState()

    document.querySelectorAll('input[type="text"]').forEach((input) => resizeInput(input))
}

function resizeInput(input) {
    const value = input.value || input.placeholder || ''
    const width = Math.max(3, Math.min(20, value.length + 1))
    input.style.width = `${width}ch`
}

function handleInput(input, type) {
    const parsed = parseNumericValue(input.value)
    markValidity(input)

    if (type === 'part') {
        part = parsed
    } else if (type === 'whole') {
        whole = parsed
    } else if (type === 'percent') {
        percent = parsed
    } else if (type === 'oldValue') {
        oldValue = parsed
    } else if (type === 'newValue') {
        newValue = parsed
    }

    calculateFrom(Number.parseInt(input.dataset.row, 10))

    if (!Number.isFinite(part)) {
        part = NaN
    }
    if (!Number.isFinite(whole)) {
        whole = NaN
    }
    if (!Number.isFinite(percent)) {
        percent = NaN
    }
    if (!Number.isFinite(oldValue)) {
        oldValue = NaN
    }
    if (!Number.isFinite(newValue)) {
        newValue = NaN
    }

    updateAll(input)
    resizeInput(input)
}

// The 100 squares under the shading never change, so they are drawn once. Each is inset by half its outline's width.
document.querySelectorAll('.restSquares, .overSquares').forEach((path) => {
    path.setAttribute('d', Array.from({ length: 100 }, (_, i) =>
        `M${i % 10 * 10 + 0.5} ${Math.floor(i / 10) * 10 + 0.5}h8v8h-8z`).join(''))
})

restoreStateFromUrl()

updateAll()

toggleFormulaVisibility()

partInputs.forEach((input, index) => {
    input.addEventListener('input', (event) => handleInput(input, 'part'))
})
wholeInputs.forEach((input, index) => {
    input.addEventListener('input', (event) => handleInput(input, 'whole'))
})
percentInputs.forEach((input, index) => {
    input.addEventListener('input', (event) => handleInput(input, 'percent'))
})

oldValueInput.addEventListener('input', (event) => handleInput(oldValueInput, 'oldValue'))
newValueInput.addEventListener('input', (event) => handleInput(newValueInput, 'newValue'))

decimalPlacesInput.addEventListener('input', (event) => {
    decimalPlaces = readDecimalPlaces()

    updateAll()
})

// On leaving the box, it shows the number of places really in use, as typing can go past its limits.
decimalPlacesInput.addEventListener('change', () => {
    decimalPlacesInput.value = decimalPlaces
})

// A link to other numbers, opened in the same tab, changes only the address after the "#", which loads nothing.
window.addEventListener('hashchange', () => {
    resetCalculator()
    restoreStateFromUrl()
    updateAll()
})

showFormulasCheckbox.addEventListener('change', toggleFormulaVisibility)

resetButton.addEventListener('click', () => {
    resetCalculator()
    updateAll()
})

document.querySelectorAll('input').forEach((input) => {
    input.addEventListener('focus', () => {
        input.select()
    })
})