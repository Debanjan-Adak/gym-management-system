import { describe, expect, it } from 'vitest'
import { findPeople, nameAsked, type Person } from './people.ts'

const p = (id: string, name: string, kind: Person['kind'] = 'member'): Person => ({ id, name, kind })
const sahil = p('1', 'Sahil Verma')
const ravi = p('2', 'Ravi Kumar')
const raviOld = p('3', 'Ravi Singh', 'removed')
const coach = p('4', 'Priya Sharma', 'staff')
const gone = p('5', 'Mohit Das', 'removed')
const jose = p('6', 'José D’Souza')
const hindi = p('7', 'साहिल खान')
const ALL = [raviOld, sahil, ravi, coach, gone, jose, hindi]

const one = (person: Person) => ({ status: 'one', person })

describe('finding a person', () => {
  it.each(['sahil', 'SAHIL', '  Sahil   Verma ', 'verma', 'sah', "Sahil's", 'sahils', 'sahil?'])('%s', (q) => {
    expect(findPeople(q, ALL)).toEqual(one(sahil))
  })
  it('ignores accents and punctuation, and reads other scripts', () => {
    expect(findPeople('jose dsouza', ALL)).toEqual(one(jose))
    expect(findPeople('साहिल', ALL)).toEqual(one(hindi))
  })
  it('finds staff and removed members', () => {
    expect(findPeople('priya', ALL)).toEqual(one(coach))
    expect(findPeople('mohit', ALL)).toEqual(one(gone))
  })
  it('lists two matches, current first', () => {
    expect(findPeople('ravi', ALL)).toEqual({ status: 'many', people: [ravi, raviOld] })
    expect(findPeople('ravis', ALL)).toEqual({ status: 'many', people: [ravi, raviOld] })
    expect(findPeople('ravi singh', ALL)).toEqual(one(raviOld))
  })
  it('gives many for two people of one name', () => {
    expect(findPeople('ravi kumar', [ravi, p('8', 'ravi  kumar')]).status).toBe('many')
  })
  it('does not let a one-word full name hide others who share it, and lists it first', () => {
    const plainSahil = p('9', 'Sahil')
    expect(findPeople('sahil', [sahil, plainSahil])).toEqual({ status: 'many', people: [plainSahil, sahil] })
  })
  it('lets a full name of two words or more win alone', () => {
    expect(findPeople('ravi kumar', [p('9', 'Ravi Kumar Singh'), ravi])).toEqual(one(ravi))
  })
  it('only suggests a misspelt name', () => {
    expect(findPeople('sahli', ALL)).toEqual({ status: 'none', near: [sahil] })
    expect(findPeople('shrama', ALL)).toEqual({ status: 'none', near: [coach] })
    expect(findPeople('ravi kumat', ALL)).toEqual({ status: 'none', near: [ravi] })
  })
  it('suggests three at most', () => {
    const many = ['Amit', 'Amir', 'Amin', 'Amil'].map((n) => p(n, n))
    expect(findPeople('amik', many)).toMatchObject({ status: 'none', near: { length: 3 } })
  })
  it('says nothing is there', () => {
    expect(findPeople('zoya', ALL)).toEqual({ status: 'none', near: [] })
    expect(findPeople('', ALL)).toEqual({ status: 'none', near: [] })
    expect(findPeople(' ?! ', ALL)).toEqual({ status: 'none', near: [] })
  })
})

describe('reading the name out of a question', () => {
  it.each([
    ['is there a member called sahil?', 'sahil'],
    ['Is there any member named Ravi Kumar', 'Ravi Kumar'],
    ['do we have a sahil', 'sahil'],
    ['do we have someone called sahil', 'sahil'],
    ['is sahil a member', 'sahil'],
    ['is Sahil a member of our gym?', 'Sahil'],
    ['koi sahil naam ka member hai', 'sahil'],
    ['sahil naam ka koi hai kya', 'sahil'],
    ['find member sahil', 'sahil'],
    ['search for ravi', 'ravi'],
    ['please find Ravi’s', 'Ravi'],
    ['is there a member called साहिल', 'साहिल'],
  ])('%s', (q, name) => {
    expect(nameAsked(q)).toBe(name)
  })
  it.each([
    'is there a problem', 'do we have dues', 'is there a member with no plan', 'find expired members', 'do we have any complaints',
    'do we have a treadmill', 'do we have a sauna', 'do we have a ladies section', 'do we have a changing room', 'is there a new member', 'is there a member who has not paid', 'is he a member',
    'kitne member hai', 'koi naya member hai', 'find a member', 'search for unpaid bills', 'is Ravi a good person', 'who is sahil',
    'how do I find a member', 'how many members are there', 'is there a member called', 'is there any member whose plan is ending',
    'sahil', 'show members',
  ])('no name in: %s', (q) => {
    expect(nameAsked(q)).toBeNull()
  })
})
