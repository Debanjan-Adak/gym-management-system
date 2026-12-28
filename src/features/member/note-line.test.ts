import { describe, expect, it } from 'vitest'
import { noteLine } from './note-line'

const line = (type: string, body: string | null, title = 'Title') => noteLine(type, title, body)

describe('noteLine', () => {
  it('gives the delete date of chat records', () => {
    expect(line('chat_retention', 'Chat messages from 21 Dec to 27 Dec will be deleted on 4 Jan. Download them before then.')).toBe('Before 4 Jan')
  })
  it('gives when a session is', () => {
    expect(line('appointment', 'Your session is on Tue 29 Dec, 07:00 AM.')).toBe('Tue 29 Dec, 7:00 AM')
    expect(line('appointment', 'Your session on Fri 01 Jan, 06:30 PM was cancelled.')).toBe('Fri 1 Jan, 6:30 PM')
    expect(line('appointment', 'Your session is now on Tue 29 Dec, 12:00 PM.')).toBe('Tue 29 Dec, 12:00 PM')
  })
  it('gives the first day and the time of several sessions', () => {
    expect(line('appointment', 'At 06:00 PM on Mon 28 Dec, Wed 30 Dec, Fri 01 Jan.')).toBe('From Mon 28 Dec, 6:00 PM')
    expect(line('appointment', 'At 06:00 PM on Mon 28 Dec.')).toBe('Mon 28 Dec, 6:00 PM')
  })
  it('gives the money and the date of a bill', () => {
    expect(line('invoice', 'Bill INV-1: 1500 INR.')).toBe('₹1,500')
    expect(line('invoice', 'Bill INV-1: 6000.00 INR. Left to pay 4000.00 INR by 05 Jan 2027.')).toBe('₹4,000 due by 5 Jan')
    expect(line('invoice', 'Bill INV-1: 1500 INR. Pay at the front desk by 05 Jan 2027 to keep your membership going.')).toBe('₹1,500 due by 5 Jan')
    expect(line('invoice', 'Bill INV-1: 6000 INR. Pay at the front desk by 05 Jan 2027.')).toBe('₹6,000 due by 5 Jan')
    expect(line('invoice', '1500 INR paid on bill INV-1. Left to pay 2500 INR.')).toBe('₹1,500 paid, ₹2,500 left')
    expect(line('invoice', '1500.50 INR paid on bill INV-1. Fully paid.')).toBe('₹1,500.50, fully paid')
  })
  it('gives when a membership starts or ends', () => {
    expect(line('membership', 'Monthly from 27 Dec 2026 to 26 Jan 2027', 'Your membership is active')).toBe('Until 26 Jan 2027')
    expect(line('membership', 'Monthly from 01 Feb 2027 to 02 Mar 2027', 'Your renewal is scheduled')).toBe('Starts 1 Feb 2027')
    expect(line('renewal_reminder', 'Monthly ends on 30 Dec 2026. Renew at the front desk.')).toBe('Ends 30 Dec')
  })
  it('says where to go for a trainer and an answered complaint', () => {
    expect(line('trainer', 'A trainer has been assigned to you. You can see them under My trainer.')).toBe('See them under My trainer')
    expect(line('complaint_action', 'Open it to see what was done and rate it.')).toBe('Rate what was done')
  })
  it('falls back to the first sentence', () => {
    expect(line('complaint_status', 'Status: In Progress')).toBe('Status: In Progress')
    expect(line('GENERAL', 'Riya Sen sent the form. Look at it.')).toBe('Riya Sen sent the form')
    expect(line('invoice', 'Something else. More.')).toBe('Something else')
  })
  it('gives nothing without a message, or when it repeats the title', () => {
    expect(line('post_review', null)).toBeNull()
    expect(line('GENERAL', '  ')).toBeNull()
    expect(line('GENERAL', 'Your post is live.', 'Your post is live')).toBeNull()
  })
})
