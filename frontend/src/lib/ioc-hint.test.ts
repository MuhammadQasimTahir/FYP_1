import { describe, expect, it } from 'vitest'

import { guessIocType, refang } from './ioc-hint'

describe('refang', () => {
  it('undoes common defanging', () => {
    expect(refang(' hxxps://evil[.]example(.)com/a ')).toBe('https://evil.example.com/a')
    expect(refang('185[.]220[.]101[.]1')).toBe('185.220.101.1')
    expect(refang('evil[dot]com')).toBe('evil.com')
    expect(refang('http[:]//x.com')).toBe('http://x.com')
  })
})

describe('guessIocType', () => {
  it.each([
    ['185.220.101.1', 'ipv4'],
    ['2001:4860:4860::8888', 'ipv6'],
    ['Billing[@]acme-invoices[.]test', 'email'],
    ['example.com', 'domain'],
    ['Sub.Example.CO.uk.', 'domain'],
    ['https://example.com/login?x=1', 'url'],
    ['44D88612FEA8A8F36DE82E1278ABB02F', 'md5'],
    ['3395856ce81f2b7382dee72602f798b642f14140', 'sha1'],
    ['275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f', 'sha256'],
  ])('detects %s as %s', (input, type) => {
    expect(guessIocType(input).type).toBe(type)
  })

  it('reports defanged input', () => {
    const hint = guessIocType('hxxp://example[.]com/test')
    expect(hint).toMatchObject({ type: 'url', wasDefanged: true, refanged: 'http://example.com/test' })
  })

  it.each(['10.0.0.5', '192.168.1.10', '127.0.0.1', '172.16.4.2', '100.64.0.1', '::1', 'fe80::1'])(
    'flags %s as private',
    (input) => {
      expect(guessIocType(input).privateIp).toBe(true)
    },
  )

  it('does not flag public addresses as private', () => {
    expect(guessIocType('8.8.8.8').privateIp).toBe(false)
  })

  it.each(['', '   ', 'hello world', '1.2.3', '999.1.1.1', 'abc123', 'localhost'])(
    'does not recognise %j',
    (input) => {
      expect(guessIocType(input).type).toBeNull()
    },
  )
})
