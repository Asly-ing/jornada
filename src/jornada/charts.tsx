import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { cumulative, money, type Movement, type Period } from './model'

export function SparklineChart({ items }: { items: Movement[] }) {
  return <div className="sparkline" aria-label="Evolución de la ganancia">
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={cumulative(items)} margin={{ left: 4, right: 4, top: 4, bottom: 4 }}>
        <Line type="monotone" dataKey="v" stroke="#6C5CE7" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>
}

export function ProfitChart({ points, period }: { points: { h: string; v: number }[]; period: Period }) {
  return <ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <BarChart data={points} barCategoryGap="26%" maxBarSize={period === 'mes' ? 64 : period === 'semana' ? 56 : 24}>
      <XAxis dataKey="h" tick={{ fontSize: 10, fill: '#6B7280' }} axisLine={false} tickLine={false} minTickGap={12} />
      <Tooltip formatter={value => [money(Number(value)), 'Ganancia']}
        contentStyle={{ background: '#172033', border: 'none', borderRadius: 10, fontSize: 12 }}
        labelStyle={{ color: '#fff' }} itemStyle={{ color: '#fff' }} cursor={{ fill: '#F5F7FB' }} />
      <ReferenceLine y={0} stroke="#E8ECF4" />
      <Bar dataKey="v" radius={[5, 5, 0, 0]} fill="#6C5CE7" isAnimationActive={false}>
        {points.map((item, index) => <Cell key={index} fill={item.v < 0 ? '#F87171' : index === points.length - 1 ? '#6C5CE7' : '#A78BFA'} />)}
      </Bar>
    </BarChart>
  </ResponsiveContainer>
}

export function ExpenseChart({ expenses, colors }: { expenses: { name: string; value: number }[]; colors: string[] }) {
  return <ResponsiveContainer width="100%" height="100%">
    <PieChart>
      <Pie data={expenses} cx="50%" cy="50%" innerRadius="60%" outerRadius="94%" paddingAngle={2} dataKey="value" isAnimationActive={false}>
        {expenses.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]} />)}
      </Pie>
    </PieChart>
  </ResponsiveContainer>
}
