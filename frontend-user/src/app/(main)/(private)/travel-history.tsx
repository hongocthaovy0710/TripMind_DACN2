import { Redirect } from 'expo-router'

export default function Screen() { return <Redirect href={{ pathname: '/trips', params: { filter: 'COMPLETED' } }} /> }
