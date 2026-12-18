import { useCallback, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '../../components/Typography'
import { tripTools, type Expense, type ExpenseInput } from '../../services/tripTools'
import { tripError } from '../../services/trips'
import { colors, radius } from '../../theme'
import { requestId } from '../../utils/requestId'
import { useScreenRefresh } from '../../hooks/useScreenRefresh'
import { CatalogMessage } from '../catalog/EditorialUI'
import { useCatalogResource } from '../catalog/useCatalogResource'
import { Chip, DateField, dateLabel, Dialog, Field, Message, moneyLabel, moneyPattern, today, ui, validDate } from './TripControls'

export function TripSpending({ trip }: { trip: string }) {
  const result = useCatalogResource(useCallback((signal: AbortSignal) => tripTools.expenses(trip, signal), [trip]))
  useScreenRefresh(result.retry,false)
  const [editor, setEditor] = useState<{ id: string; expense?: Expense }>()
  const [remove, setRemove] = useState<Expense>()
  const [busy, setBusy] = useState(false)
  const work = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function write(action: () => Promise<unknown>, message: string) {
    if (work.current) return
    work.current = true
    setBusy(true); setError(''); setNotice('')
    try { await action(); setEditor(undefined); setRemove(undefined); setNotice(message); result.retry() }
    catch (failure) { setError(tripError(failure)) }
    finally { work.current = false; setBusy(false) }
  }

  if (result.status === 'loading') return <CatalogMessage loading message="Đang tải chi tiêu…" />
  if (result.status === 'error') return <CatalogMessage message={result.message} retry={result.retry} />
  const { budget, currencyCode, total, remaining, overBudget, usedPercent, categories, breakdown, items } = result.data
  const format = (amount: string | null) => moneyLabel(amount, currencyCode)
  return <View style={ui.stack}>
    <View style={[ui.spread, ui.row]}>
      <Text accessibilityRole="header" style={ui.title}>Chi tiêu chuyến đi</Text>
      <Chip label="Thêm khoản chi" active disabled={!categories.length || busy} press={() => { setError(''); setEditor({ id: requestId() }) }} />
    </View>
    <View style={[ui.panel, ui.stack]}>
      <View style={ui.row}><Text style={ui.label}>Ngân sách · {format(budget)}</Text><Text style={ui.label}>Đã chi · {format(total)}</Text></View>
      {remaining != null && <Text style={ui.copy}>{overBudget !== '0' ? 'Vượt ngân sách · ' + format(overBudget) : 'Còn lại · ' + format(remaining)}</Text>}
      {usedPercent != null && <View style={ui.stack}>
        <Text style={ui.small}>Đã sử dụng {usedPercent.toLocaleString('vi-VN')}% ngân sách</Text>
        <View style={styles.track}><View style={[styles.fill,{width: `${Math.min(100,usedPercent)}%`}]} /></View>
      </View>}
      {!!breakdown.length && <>
        <Text style={ui.label}>Cơ cấu chi tiêu</Text>
        {breakdown.map(row => <View style={ui.stack} key={row.category}>
          <View style={ui.spread}><Text style={ui.small}>{row.category}</Text><Text style={ui.small}>{format(row.amount)} · {row.percent}%</Text></View>
          <View style={styles.track}><View style={[styles.fill,{width: `${row.percent}%`}]} /></View>
        </View>)}
      </>}
    </View>
    {!!notice && <Message>{notice}</Message>}
    {!!error && !editor && !remove && <Message error>{error}</Message>}
    {!items.length && <Message>Chưa có khoản chi thực tế.</Message>}
    {items.map(item => <View key={item.id} style={[ui.panel,ui.stack]}>
      <View style={[ui.spread,ui.row]}><Text style={ui.label}>{item.description}</Text><Text style={ui.label}>{format(item.amount)}</Text></View>
      <Text style={ui.small}>{item.category} · {dateLabel(item.spentOn)}</Text>
      {!!item.notes && <Text style={ui.copy}>{item.notes}</Text>}
      <View style={ui.row}>
        <Chip label="Sửa khoản chi" accessibleName={'Sửa ' + item.description} disabled={busy} press={() => { setError(''); setEditor({ id:item.id, expense:item }) }} />
        <Chip label="Xóa khoản chi" accessibleName={'Xóa ' + item.description} danger disabled={busy} press={() => { setError(''); setRemove(item) }} />
      </View>
    </View>)}
    {editor && <ExpenseEditor key={editor.id} expense={editor.expense} categories={categories} currency={currencyCode} busy={busy}
      error={error} close={() => { if (!busy) setEditor(undefined) }}
      save={input => { void write(() => tripTools.saveExpense(trip,editor.id,input,!!editor.expense),'Đã lưu khoản chi.') }} />}
    {remove && <Dialog title="Xóa khoản chi?" close={() => { if (!busy) setRemove(undefined) }}>
      <Text style={ui.copy}>{remove.description} · {format(remove.amount)}</Text>
      {!!error && <Message error>{error}</Message>}
      <View style={ui.row}><Chip label="Hủy" disabled={busy} press={()=>setRemove(undefined)} />
        <Chip label="Xóa khoản chi" danger disabled={busy} press={()=>{void write(()=>tripTools.removeExpense(trip,remove.id),'Đã xóa khoản chi.')}} /></View>
    </Dialog>}
  </View>
}

function ExpenseEditor({ expense, categories, currency, busy, error, save, close }: {
  expense?: Expense; categories: {id: number; name: string}[]; currency: string; busy: boolean; error: string
  save: (input: ExpenseInput) => void; close: () => void
}) {
  const choices = expense && !categories.some(item => item.id === expense.categoryId)
    ? [...categories,{id:expense.categoryId,name:expense.category}] : categories
  const [categoryId, setCategory] = useState(expense?.categoryId ?? choices[0]?.id)
  const [description, setDescription] = useState(expense?.description ?? '')
  const [amount, setAmount] = useState(expense?.amount ?? '')
  const [spentOn, setDate] = useState(expense?.spentOn ?? today())
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const valid = categoryId != null && description.trim() && moneyPattern.test(amount.trim()) && /[1-9]/.test(amount) && validDate(spentOn)
  return <Dialog title={expense ? 'Sửa khoản chi' : 'Khoản chi mới'} close={close}>
    <Text style={ui.label}>Danh mục</Text>
    <View style={ui.row}>{choices.map(item=><Chip key={item.id} label={item.name} active={categoryId===item.id} disabled={busy} press={()=>setCategory(item.id)} />)}</View>
    <Field label="Nội dung khoản chi" value={description} onChangeText={setDescription} maxLength={180} />
    <Field label={'Số tiền ('+currency+')'} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={20} />
    <DateField label="Ngày chi" value={spentOn} change={setDate} />
    <Field label="Ghi chú riêng · tùy chọn" value={notes} onChangeText={setNotes} multiline maxLength={500} />
    {!!error && <Message error>{error}</Message>}
    <View style={ui.row}><Chip label="Hủy" disabled={busy} press={close} />
      <Chip label="Lưu khoản chi" active disabled={!valid || busy} press={()=>{
        if (categoryId != null) save({ categoryId, description: description.trim(), amount: amount.trim().replace(',','.'), spentOn, notes:notes.trim()||null })
      }} /></View>
  </Dialog>
}

export function TripPacking({ trip }: { trip: string }) {
  const result = useCatalogResource(useCallback((signal: AbortSignal) => tripTools.packing(trip, signal), [trip]))
  useScreenRefresh(result.retry,false)
  const [name,setName] = useState('')
  const [category,setCategory] = useState<number>()
  const [quantity,setQuantity] = useState('1')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const pending = useRef(false)
  const key = useRef<{ signature: string; id: string } | undefined>(undefined)

  async function write(action: () => Promise<unknown>) {
    if (pending.current) return
    pending.current=true; setError(''); setBusy(true)
    try { await action(); result.retry() }
    catch (failure) { setError(tripError(failure)) }
    finally { pending.current=false; setBusy(false) }
  }

  if (result.status === 'loading') return <CatalogMessage loading message="Đang tải hành lý…" />
  if (result.status === 'error') return <CatalogMessage message={result.message} retry={result.retry} />
  const { categories,items } = result.data
  const categoryId=category ?? categories[0]?.id
  const number=Number(quantity)
  const complete=items.filter(item=>item.packed).length
  return <View style={ui.stack}>
    <Text accessibilityRole="header" style={ui.title}>Hành lý</Text>
    <Text style={ui.copy}>{complete}/{items.length} mục đã chuẩn bị</Text>
    <View style={[ui.panel,ui.stack]}>
      <View style={ui.row}>{categories.map(item=><Chip key={item.id} label={item.name} active={categoryId===item.id} disabled={busy} press={()=>setCategory(item.id)} />)}</View>
      <Field label="Tên món đồ" value={name} onChangeText={setName} maxLength={140} />
      <Field label="Số lượng" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" maxLength={5} />
      <Chip label="Thêm vào hành lý" active disabled={busy || !name.trim() || categoryId==null || !/^\d+$/.test(quantity) || number<1 || number>32767}
        press={()=>{ if(categoryId==null)return; void write(async()=>{
          const signature=JSON.stringify([categoryId,name.trim(),number])
          if(key.current?.signature!==signature)key.current={signature,id:requestId()}
          await tripTools.addPacking(trip,{id:key.current.id,categoryId,name:name.trim(),quantity:number})
          key.current=undefined; setName(''); setQuantity('1')
        }) }} />
    </View>
    {!!error && <Message error>{error}</Message>}
    {!items.length && <Message>Chưa có đồ trong danh sách hành lý.</Message>}
    {items.map(item=><View key={item.id} style={[ui.panel,ui.stack]}>
      <Text style={ui.label}>{item.name} · {item.quantity}</Text><Text style={ui.small}>{item.category}</Text>
      <View style={ui.row}>
        <Chip label={item.packed?'Đã chuẩn bị':'Đánh dấu đã chuẩn bị'} accessibleName={(item.packed?'Bỏ đánh dấu ':'Đánh dấu ') + item.name}
          active={item.packed} disabled={busy} press={()=>{void write(()=>tripTools.setPacked(trip,item.id,!item.packed))}} />
        <Chip label="Bỏ món đồ" accessibleName={'Bỏ ' + item.name} danger disabled={busy} press={()=>{void write(()=>tripTools.removePacking(trip,item.id))}} />
      </View>
    </View>)}
  </View>
}

const styles=StyleSheet.create({
  track:{height:8,borderRadius:radius.control,backgroundColor:colors.tint,overflow:'hidden'},
  fill:{height:'100%',backgroundColor:colors.primary},
})
