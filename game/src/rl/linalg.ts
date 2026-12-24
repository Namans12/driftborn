export type Matrix = number[][]

export function dot(a: readonly number[], b: readonly number[]): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

export function multiply(m: Matrix, v: readonly number[]): number[] {
  return m.map((row) => dot(row, v))
}

/** Lower-triangular L with L * Lᵀ = m, for a symmetric positive-definite m. */
export function cholesky(m: Matrix): Matrix {
  const n = m.length
  const L = m.map(() => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = m[i][j]
      for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k]
      if (i !== j) {
        L[i][j] = sum / L[j][j]
      } else {
        if (!(sum > 0)) throw new Error('Matrix is not positive definite')
        L[i][i] = Math.sqrt(sum)
      }
    }
  }
  return L
}

/** Inverse of a symmetric positive-definite matrix. */
export function inverse(m: Matrix): Matrix {
  const n = m.length
  const L = cholesky(m)
  // Columns of L⁻¹, by forward substitution; then m⁻¹ = L⁻ᵀ L⁻¹.
  const Linv = m.map(() => new Array<number>(n).fill(0))
  for (let col = 0; col < n; col++) {
    for (let i = col; i < n; i++) {
      let sum = i === col ? 1 : 0
      for (let k = col; k < i; k++) sum -= L[i][k] * Linv[k][col]
      Linv[i][col] = sum / L[i][i]
    }
  }
  return m.map((_, i) =>
    m.map((_, j) => {
      let sum = 0
      for (let k = Math.max(i, j); k < n; k++) sum += Linv[k][i] * Linv[k][j]
      return sum
    }),
  )
}
