import { describe, expect, it } from 'vitest'
import {
  rutValido,
  validarCandidato,
  validarEntrevista,
  validarInforme,
  validarSolicitud,
  validarUsuario,
  validarObservacion,
  validarDocumento,
  validarOferta,
  esCorreoCorporativo,
  sumarDias,
} from '../validaciones.js'

const candidatoValido = {
  rut: '12.345.678-5',
  nombre: 'Postulante de Prueba',
  correo: 'postulante@ejemplo.cl',
  telefono: '+56 9 1234 5678',
  cargo: 'Operador de Planta',
  familiaCargo: 'Operario Calificado',
  ubicacion: 'Planta Calbuco',
  origen: 'Externo',
}

const competencia = (cambios = {}) => ({
  nombre: 'Trabajo en equipo',
  criterio: 'Relata ejemplos concretos',
  fortalezas: 'Colabora con su turno',
  oportunidades: 'Delegar más tareas',
  ...cambios,
})

describe('rutValido', () => {
  it('acepta un RUT válido escrito con puntos y guion', () => {
    expect(rutValido('12.345.678-5')).toBe(true)
  })

  it('acepta un RUT válido escrito sin puntos ni guion', () => {
    expect(rutValido('123456785')).toBe(true)
  })

  it('rechaza un RUT con dígito verificador incorrecto', () => {
    expect(rutValido('12.345.678-9')).toBe(false)
  })

  it('acepta el dígito verificador K en mayúscula', () => {
    expect(rutValido('10.000.013-K')).toBe(true)
  })

  it('acepta el dígito verificador k en minúscula', () => {
    expect(rutValido('10.000.013-k')).toBe(true)
  })

  it('rechaza un RUT vacío o ausente', () => {
    expect(rutValido('')).toBe(false)
    expect(rutValido(undefined)).toBe(false)
  })

  it('rechaza un RUT con letras en el cuerpo', () => {
    expect(rutValido('12.34A.678-5')).toBe(false)
  })
})

describe('validarCandidato', () => {
  it('no reporta errores cuando el postulante tiene todos sus datos correctos', () => {
    expect(validarCandidato(candidatoValido)).toEqual({})
  })

  it('exige todos los campos obligatorios cuando el formulario está vacío', () => {
    const errores = validarCandidato({})
    expect(Object.keys(errores).sort()).toEqual(['cargo', 'correo', 'familiaCargo', 'nombre', 'origen', 'rut', 'telefono', 'ubicacion'])
  })

  it('exige seleccionar la ubicación del postulante', () => {
    const errores = validarCandidato({ ...candidatoValido, ubicacion: '' })
    expect(errores).toEqual({ ubicacion: 'Selecciona la ubicación.' })
  })

  it('exige indicar si el postulante es interno o externo', () => {
    const errores = validarCandidato({ ...candidatoValido, origen: '' })
    expect(errores).toEqual({ origen: 'Indica si el postulante es interno o externo.' })
  })

  it('rechaza un correo sin dominio', () => {
    expect(validarCandidato({ ...candidatoValido, correo: 'postulante@' }).correo).toBeDefined()
  })

  it('rechaza un teléfono que no es celular chileno', () => {
    expect(validarCandidato({ ...candidatoValido, telefono: '22 123 4567' }).telefono).toBeDefined()
  })

  it('acepta un celular chileno sin código de país', () => {
    expect(validarCandidato({ ...candidatoValido, telefono: '912345678' }).telefono).toBeUndefined()
  })

  it('rechaza un nombre de menos de 3 caracteres', () => {
    expect(validarCandidato({ ...candidatoValido, nombre: 'Al' }).nombre).toBeDefined()
  })
})

describe('validarSolicitud', () => {
  const solicitudValida = { candidatoId: '1', cargo: 'Operador de Planta', familiaCargo: 'Operario Calificado', responsableId: 'abc' }

  it('no reporta errores cuando la solicitud está completa', () => {
    expect(validarSolicitud(solicitudValida)).toEqual({})
  })

  it('exige elegir postulante, cargo, familia y evaluador', () => {
    const errores = validarSolicitud({})
    expect(Object.keys(errores).sort()).toEqual(['candidatoId', 'cargo', 'familiaCargo', 'responsable'])
  })

  it('exige asignar un profesional evaluador', () => {
    expect(validarSolicitud({ ...solicitudValida, responsableId: '' }).responsable).toBeDefined()
  })
})

const hoy = new Date().toLocaleDateString('en-CA')

describe('validarEntrevista', () => {
  it('acepta una entrevista hoy o en los próximos días, en horario laboral', () => {
    expect(validarEntrevista({ fecha: hoy, hora: '10:00' })).toEqual({})
    expect(validarEntrevista({ fecha: sumarDias(hoy, 5), hora: '19:30', duracionMin: '60' })).toEqual({})
  })

  it('rechaza fechas pasadas o demasiado lejanas', () => {
    expect(validarEntrevista({ fecha: sumarDias(hoy, -1), hora: '10:00' }).fecha).toMatch(/pasada/)
    expect(validarEntrevista({ fecha: sumarDias(hoy, 200), hora: '10:00' }).fecha).toMatch(/120 días/)
  })

  it('rechaza horas fuera del horario laboral y duraciones inválidas', () => {
    const errores = validarEntrevista({ fecha: hoy, hora: '07:30', duracionMin: '5' })
    expect(errores.hora).toMatch(/horario laboral/)
    expect(errores.duracionMin).toMatch(/15 y 180/)
  })

  it('exige fecha y hora de la entrevista', () => {
    const errores = validarEntrevista({ fecha: '', hora: '' })
    expect(errores.fecha).toBeDefined()
    expect(errores.hora).toBeDefined()
  })
})

describe('validarInforme', () => {
  const informeValido = {
    fecha: '2026-10-05',
    categoria: 'Recomendado',
    conclusion: 'Perfil adecuado para el cargo.',
    competencias: [competencia(), competencia({ nombre: 'Comunicación' })],
  }

  it('no reporta errores cuando el informe está completo', () => {
    expect(validarInforme(informeValido, '2026-10-01')).toEqual({})
  })

  it('rechaza una conclusión de menos de 10 caracteres', () => {
    expect(validarInforme({ ...informeValido, conclusion: 'Apto' }, '2026-10-01').conclusion).toBeDefined()
  })

  it('rechaza el informe si alguna competencia está incompleta', () => {
    const informe = { ...informeValido, competencias: [competencia(), competencia({ fortalezas: '' })] }
    expect(validarInforme(informe, '2026-10-01').competencias).toBeDefined()
  })

  it('exige seleccionar la categoría del evaluado', () => {
    expect(validarInforme({ ...informeValido, categoria: '' }, '2026-10-01').categoria).toBeDefined()
  })

  it('rechaza una fecha de evaluación anterior a la solicitud', () => {
    expect(validarInforme({ ...informeValido, fecha: '2026-09-01' }, '2026-10-01').fecha).toBeDefined()
  })
})

describe('validarUsuario', () => {
  const usuarioValido = { nombre: 'Usuario de Prueba', correo: 'usuario@aquachile.cl', rol: 'evaluador', password: 'clave-segura' }

  it('exige el dominio corporativo @aquachile.cl', () => {
    expect(validarUsuario({ ...usuarioValido, correo: 'usuario@gmail.com' }).correo).toMatch(/@aquachile\.cl/)
    expect(esCorreoCorporativo(' Persona@AquaChile.cl ')).toBe(true)
  })

  it('no reporta errores cuando la cuenta nueva está completa', () => {
    expect(validarUsuario(usuarioValido)).toEqual({})
  })

  it('exige nombre, correo y contraseña cuando el formulario de creación está vacío', () => {
    const errores = validarUsuario({ nombre: '', correo: '', rol: 'analista', password: '' })
    expect(Object.keys(errores).sort()).toEqual(['correo', 'nombre', 'password'])
  })

  it('rechaza una contraseña inicial de menos de 8 caracteres', () => {
    expect(validarUsuario({ ...usuarioValido, password: '1234567' }).password).toBeDefined()
  })

  it('no exige contraseña al editar un usuario existente', () => {
    expect(validarUsuario({ ...usuarioValido, password: '' }, { edicion: true })).toEqual({})
  })

  it('rechaza un correo con formato inválido', () => {
    expect(validarUsuario({ ...usuarioValido, correo: 'usuario.ejemplo.cl' }).correo).toBeDefined()
  })

  it('rechaza un rol que no existe en el sistema', () => {
    expect(validarUsuario({ ...usuarioValido, rol: 'administrador' }).rol).toBeDefined()
  })
})

describe('Validaciones EFT', () => {
  it('suma días cruzando meses y años', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('valida el plazo comprometido de la solicitud', () => {
    const base = { candidatoId: '1', cargo: 'Operario', familiaCargo: 'Técnico A', responsableId: 'e1' }
    expect(validarSolicitud({ ...base, fechaLimite: sumarDias(hoy, -2) }).fechaLimite).toMatch(/pasado/)
    expect(validarSolicitud({ ...base, fechaLimite: sumarDias(hoy, 120) }).fechaLimite).toMatch(/90 días/)
    // Un plazo que no se modificó se acepta aunque ya esté vencido.
    expect(validarSolicitud({ ...base, fechaLimite: '2020-01-01', fechaLimiteOriginal: '2020-01-01' })).toEqual({})
  })

  it('valida la fecha de cierre de la oferta', () => {
    const oferta = { cargo: 'Operario', familiaCargo: 'x', ubicacion: 'y', modalidad: 'Presencial', cupos: 1, descripcion: 'd'.repeat(20), funciones: 'f'.repeat(10), requisitos: 'r'.repeat(10), beneficios: 'bbbbb', sueldoMin: 1, sueldoMax: 2 }
    expect(validarOferta({ ...oferta, fechaCierre: '2020-01-01' }).fechaCierre).toMatch(/pasado/)
    expect(validarOferta({ ...oferta, fechaPublicacion: sumarDias(hoy, 10), fechaCierre: sumarDias(hoy, 5) }).fechaCierre).toMatch(/anterior/)
    expect(validarOferta({ ...oferta, fechaCierre: sumarDias(hoy, 5) })).toEqual({})
  })

  it('valida observaciones y documentos de la carpeta', () => {
    expect(validarObservacion('hola')).toMatch(/5 caracteres/)
    expect(validarObservacion('x'.repeat(1001))).toMatch(/1000/)
    expect(validarObservacion('Observación válida')).toBeNull()
    expect(validarDocumento(null)).toMatch(/Adjunta/)
    expect(validarDocumento({ name: 'a.pdf', type: 'application/pdf', size: 6 * 1024 * 1024 })).toMatch(/5 MB/)
    expect(validarDocumento({ name: 'a.txt', type: 'text/plain', size: 10 })).toBeNull()
    expect(validarDocumento({ name: 'a.exe', type: 'application/octet-stream', size: 10 })).toMatch(/PDF o de texto/)
  })
})
