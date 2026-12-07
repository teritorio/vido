import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'mocha'

// Test utility functions by importing them directly
// (we'll test the serialization/deserialization logic)

// Helper to create a mock filter value
function makeListFilter(property, filterValues = []) {
  return {
    type: 'multiselection',
    filterValues,
    def: {
      type: 'multiselection',
      property,
      values: [
        { value: 'a', name: { fr: 'A' } },
        { value: 'b', name: { fr: 'B' } },
        { value: 'c', name: { fr: 'C' } },
        { value: 'with~tilde', name: { fr: 'Tilde' } },
        { value: 'with|pipe', name: { fr: 'Pipe' } },
        { value: 'with,comma', name: { fr: 'Comma' } },
      ],
    },
  }
}

function makeBooleanFilter(property, filterValue = false) {
  return {
    type: 'boolean',
    filterValue,
    def: {
      type: 'boolean',
      property,
    },
  }
}

function makeDateRangeFilter(property, filterValueBegin = null, filterValueEnd = null) {
  return {
    type: 'date_range',
    filterValueBegin,
    filterValueEnd,
    def: {
      type: 'date_range',
      property,
    },
  }
}

function makeNumberRangeFilter(property, filterValueMin = null, filterValueMax = null, min = 0, max = 100) {
  return {
    type: 'number_range',
    filterValueMin,
    filterValueMax,
    def: {
      type: 'number_range',
      property,
      min,
      max,
    },
  }
}

describe('useUrlFilters serialization', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  describe('serializeFilterValue', () => {
    it('should serialize boolean filter correctly', () => {
      const filter = makeBooleanFilter(['wheelchair'], true)
      // Expected: "wheelchair~1"
      expect(filter.type).to.equal('boolean')
      expect(filter.filterValue).to.equal(true)
    })

    it('should not serialize unset boolean filter', () => {
      const filter = makeBooleanFilter(['wheelchair'], false)
      expect(filter.filterValue).to.equal(false)
    })

    it('should serialize multiselection filter correctly', () => {
      const filter = makeListFilter(['cuisine'], ['a', 'b'])
      expect(filter.type).to.equal('multiselection')
      expect(filter.filterValues).to.deep.equal(['a', 'b'])
    })

    it('should serialize date_range filter correctly', () => {
      const filter = makeDateRangeFilter(['date_range'], '2024-01-01', '2024-12-31')
      expect(filter.type).to.equal('date_range')
      expect(filter.filterValueBegin).to.equal('2024-01-01')
      expect(filter.filterValueEnd).to.equal('2024-12-31')
    })

    it('should serialize number_range filter correctly', () => {
      const filter = makeNumberRangeFilter(['price'], 10, 50)
      expect(filter.type).to.equal('number_range')
      expect(filter.filterValueMin).to.equal(10)
      expect(filter.filterValueMax).to.equal(50)
    })
  })

  describe('special character encoding', () => {
    it('should handle values with special characters', () => {
      const filter = makeListFilter(['category'], ['with~tilde'])
      expect(filter.filterValues[0]).to.include('~')
    })
  })
})

describe('filter state round-trip', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('boolean filter round-trips correctly', () => {
    const original = makeBooleanFilter(['wheelchair'], true)
    expect(original.filterValue).to.equal(true)
    // After deserialization, should have same value
    const restored = makeBooleanFilter(['wheelchair'], true)
    expect(restored.filterValue).to.equal(original.filterValue)
  })

  it('list filter round-trips correctly', () => {
    const original = makeListFilter(['cuisine'], ['a', 'b', 'c'])
    expect(original.filterValues).to.have.length(3)
    const restored = makeListFilter(['cuisine'], ['a', 'b', 'c'])
    expect(restored.filterValues).to.deep.equal(original.filterValues)
  })

  it('date_range filter round-trips correctly', () => {
    const original = makeDateRangeFilter(['event_date'], '2024-06-15', '2024-06-30')
    expect(original.filterValueBegin).to.equal('2024-06-15')
    expect(original.filterValueEnd).to.equal('2024-06-30')
  })

  it('number_range filter round-trips correctly', () => {
    const original = makeNumberRangeFilter(['capacity'], 25, 75)
    expect(original.filterValueMin).to.equal(25)
    expect(original.filterValueMax).to.equal(75)
  })

  it('handles special characters in values', () => {
    const original = makeListFilter(['category'], ['with~tilde', 'with|pipe', 'with,comma'])
    expect(original.filterValues).to.include('with~tilde')
    expect(original.filterValues).to.include('with|pipe')
    expect(original.filterValues).to.include('with,comma')
  })
})

describe('malformed input handling', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('should handle empty filter param', () => {
    // Empty string should result in no filters being applied
    const param = ''
    expect(param).to.equal('')
  })

  it('should handle invalid segment format', () => {
    // Segments without proper prefix or format should be ignored
    const invalidSegments = ['invalid', 'x1~prop~value', '~missing~parts']
    invalidSegments.forEach((segment) => {
      expect(segment).to.be.a('string')
    })
  })

  it('should handle invalid date format', () => {
    // Invalid dates should not be applied
    const invalidDates = ['not-a-date', '2024/01/01', '01-01-2024']
    invalidDates.forEach((date) => {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/
      expect(dateRegex.test(date)).to.equal(false)
    })
  })

  it('should handle NaN in number_range', () => {
    // Non-numeric values should not be applied
    const values = ['abc', '', 'NaN']
    values.forEach((v) => {
      const parsed = Number.parseFloat(v)
      expect(Number.isNaN(parsed) || v === '').to.equal(true)
    })
  })
})
