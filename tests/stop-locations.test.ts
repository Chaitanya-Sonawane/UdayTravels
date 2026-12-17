import { describe, it, expect } from 'vitest'
import {
  AHILYANAGAR_PICKUP_RAW,
  PUNE_DROP_RAW,
  PUNE_PICKUP_RAW,
  SEED_ROUTES,
} from '@/lib/routes/seed-data'
import {
  AHILYANAGAR_STOP_LOCATIONS,
  PUNE_STOP_LOCATIONS,
  OFFICE_MAP_URL,
  resolveStopLocation,
  getStopMapUrl,
  findStopSequenceIndex,
} from '@/lib/routes/stop-locations'
import { ROUTES } from '@/lib/config/routes'

describe('Canonical Route Stop Locations & Google Maps Pin Coordinates', () => {
  it('defines all 20 Ahilyanagar pickup stops in exact sequence order with valid Google Maps links', () => {
    const expectedNames = [
      'Office',
      'Ekveera Chowk',
      'Yashoda Nagar',
      'HDFC Bank',
      'Wani Nagar',
      'Petrol Pump',
      'Bhistbagh',
      'Balaji Kaman',
      'Sonanagar',
      'Professor Chowk',
      'Premdan Chowk',
      'Zopadi Canteen',
      'Sarda College',
      'Delhi Gate',
      'Nepti Naka Chowk',
      'Swastik Chowk',
      'Vinayak Nagar',
      'Kinetic Chowk',
      'Rangoli Hotel',
      'Ambika Nagar Stop',
    ]

    expect(AHILYANAGAR_STOP_LOCATIONS).toHaveLength(20)
    expect(AHILYANAGAR_PICKUP_RAW.map((s) => s.name)).toEqual(expectedNames)
    expect(ROUTES.PUN_AHM.dropPoints).toEqual(expectedNames)

    for (const stop of SEED_ROUTES.ahilyanagar_to_pune.pickupPoints) {
      expect(stop.mapUrl).toMatch(/^https:\/\//)
    }

    expect(getStopMapUrl('Office', 'Ahilyanagar')).toBe(OFFICE_MAP_URL)
    expect(getStopMapUrl('HDFC Bank', 'Ahilyanagar')).toContain('19.1278978,74.7392382')
    expect(getStopMapUrl('Wani Nagar', 'Ahilyanagar')).toContain('19.1284518,74.7374167')
    expect(getStopMapUrl('Petrol Pump', 'Ahilyanagar')).toContain('19.1291623,74.7348578')
    expect(getStopMapUrl('Bhistbagh', 'Ahilyanagar')).toContain('19.1298351,74.7322812')
    expect(getStopMapUrl('Balaji Kaman', 'Ahilyanagar')).toContain('19.1275836,74.732643')
    expect(getStopMapUrl('Sonanagar', 'Ahilyanagar')).toContain('19.1255052,74.7331711')
    expect(getStopMapUrl('Professor Chowk', 'Ahilyanagar')).toContain('19.1186505,74.7352159')
    expect(getStopMapUrl('Premdan Chowk', 'Ahilyanagar')).toContain('19.1170846,74.7294066')
    expect(getStopMapUrl('Zopadi Canteen', 'Ahilyanagar')).toContain('19.1140238,74.7302595')
    expect(getStopMapUrl('Sarda College', 'Ahilyanagar')).toContain('19.1092396,74.7337632')
    expect(getStopMapUrl('Delhi Gate', 'Ahilyanagar')).toContain('19.0978305,74.7321444')
    expect(getStopMapUrl('Nepti Naka Chowk', 'Ahilyanagar')).toContain('19.0955706,74.7299474')
    expect(getStopMapUrl('Swastik Chowk', 'Ahilyanagar')).toContain('19.0835792,74.7334289')
    expect(getStopMapUrl('Vinayak Nagar', 'Ahilyanagar')).toContain('19.0758603,74.7304925')
    expect(getStopMapUrl('Kinetic Chowk', 'Ahilyanagar')).toContain('19.0739708,74.7257702')
    expect(getStopMapUrl('Rangoli Hotel', 'Ahilyanagar')).toContain('19.0668046,74.7120601')
    expect(getStopMapUrl('Ambika Nagar Stop', 'Ahilyanagar')).toContain('19.0622041,74.706126')
  })

  it('defines all 11 Pune stops in exact sequence order with valid Google Maps links', () => {
    const expectedPuneNames = [
      'Wakadewadi',
      'Sangamwadi',
      'Yerwada',
      'Shastri Nagar',
      'Ramwadi',
      'Four Points',
      'Wadgaonsheri',
      'Chandan Nagar',
      'Tata Guard Room',
      'Kharadi Byepass',
      'Wagholi',
    ]

    expect(PUNE_STOP_LOCATIONS).toHaveLength(11)
    expect(PUNE_DROP_RAW).toEqual(expectedPuneNames)
    expect(PUNE_PICKUP_RAW.map((s) => s.name)).toEqual(expectedPuneNames)
    expect(ROUTES.AHM_PUN.dropPoints).toEqual(expectedPuneNames)

    expect(getStopMapUrl('Wakadewadi', 'Pune')).toContain('18.5417241,73.851536')
    expect(getStopMapUrl('Sangamwadi', 'Pune')).toContain('18.5386048,73.8648498')
    expect(getStopMapUrl('Yerwada', 'Pune')).toContain('18.546488,73.8901045')
    expect(getStopMapUrl('Shastri Nagar', 'Pune')).toContain('18.5529271,73.8982735')
    expect(getStopMapUrl('Ramwadi', 'Pune')).toContain('18.5569657,73.9081665')
    expect(getStopMapUrl('Four Points', 'Pune')).toContain('18.5619046,73.9213026')
    expect(getStopMapUrl('Wadgaonsheri', 'Pune')).toContain('18.5584167,73.9105986')
    expect(getStopMapUrl('Chandan Nagar', 'Pune')).toContain('Chandan%20Nagar')
    expect(getStopMapUrl('Tata Guard Room', 'Pune')).toContain('18.5633517,73.9320643')
    expect(getStopMapUrl('Kharadi Byepass', 'Pune')).toContain('18.5626452,73.9396714')
    expect(getStopMapUrl('Wagholi', 'Pune')).toContain('18.5821251,73.9875153')
  })

  it('resolves legacy spelling aliases cleanly for sequence ordering and map lookups', () => {
    const ahmNames = AHILYANAGAR_PICKUP_RAW.map((s) => s.name)
    expect(findStopSequenceIndex('Delhigate', ahmNames)).toBe(13)
    expect(findStopSequenceIndex('Ekvira Chowk', ahmNames)).toBe(1)
    expect(findStopSequenceIndex('Vaani Nagar', ahmNames)).toBe(4)
    expect(findStopSequenceIndex('Bhistabgh', ahmNames)).toBe(6)
    expect(findStopSequenceIndex('Bhistbag Chowk', ahmNames)).toBe(6)
    expect(findStopSequenceIndex('Sona Nagar Chowk', ahmNames)).toBe(8)

    expect(resolveStopLocation('Ramwadi Naka', 'Pune')?.canonicalName).toBe('Ramwadi')
    expect(resolveStopLocation('Kharadi Bye Pass', 'Pune')?.canonicalName).toBe('Kharadi Byepass')
  })
})
