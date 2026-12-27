// Calcula con el código de la app las cifras de las rutas ficticias. No es un test:
// se ejecuta con `flutter test` porque el código de la app importa Flutter.
// Lo copia y lo lanza `npm run reference:update`.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:tolochatracks/core/calculos/calculos_ruta.dart';
import 'package:tolochatracks/core/models/configuracion_parciales.dart';
import 'package:tolochatracks/core/models/estadisticas_ruta.dart';
import 'package:tolochatracks/core/models/sesion.dart';

List<List<double>> _serie(List<MuestraRuta> muestras) => [
  for (final muestra in muestras) [muestra.x, muestra.y],
];

Map<String, Object?> _parcial(ParcialRuta p) => {
  'numero': p.numero,
  'distanciaMetros': p.distanciaMetros,
  'duracionMicros': p.duracion.inMicroseconds,
  'velocidadMedia': p.velocidadMedia,
  'altitudMedia': p.altitudMedia,
  'completo': p.completo,
  'destacado': p.destacado.name,
};

void main() {
  test('genera las referencias', () {
    final carpeta = Directory(Platform.environment['REFERENCE_DIR']!);
    final entradas =
        carpeta
            .listSync()
            .whereType<File>()
            .where((f) => f.path.endsWith('.input.json'))
            .toList()
          ..sort((a, b) => a.path.compareTo(b.path));
    final configuraciones = <String, ConfiguracionParciales>{
      for (final metros in ConfiguracionParciales.pasosDistanciaMetros)
        'distancia-$metros': ConfiguracionParciales.distancia(metros),
      for (final segundos in ConfiguracionParciales.pasosTiempoSegundos)
        'tiempo-$segundos': ConfiguracionParciales.tiempo(
          Duration(seconds: segundos),
        ),
    };

    for (final entrada in entradas) {
      final sesion = Sesion.desdeJson(
        jsonDecode(entrada.readAsStringSync()) as Map<String, Object?>,
      );
      EstadisticasRuta calcular(ConfiguracionParciales parciales) =>
          calcularEstadisticas(
            sesion.puntos,
            duracionActiva: sesion.duracionActiva,
            inicio: sesion.inicio,
            fin: sesion.fin,
            actividad: sesion.actividad,
            parciales: parciales,
          );
      final e = calcular(ConfiguracionParciales.porDefecto);
      final resultado = <String, Object?>{
        'resumen': {
          'distanciaMetros': e.distanciaMetros,
          'tiempoActivoMs': e.duracionActiva.inMilliseconds,
          'tiempoTotalMs': e.duracionTotal.inMilliseconds,
          'velocidadMedia': e.velocidadMedia,
          'velocidadMediaTotal': e.velocidadMediaTotal,
          'velocidadMediaMovimiento': e.velocidadMediaMovimiento,
          'velocidadMaxima': e.velocidadMaxima,
          'ritmoMedioMs': e.ritmoMedio?.inMilliseconds,
          'desnivelPositivo': e.desnivelPositivo,
          'desnivelNegativo': e.desnivelNegativo,
          'altitudMinima': e.altitudMinima,
          'altitudMaxima': e.altitudMaxima,
          'puntosValidos': e.puntos,
        },
        'porMinuto': [for (final m in e.porMinuto) m.metros],
        'series': {
          'distancia': _serie(e.serieDistancia),
          'velocidad': _serie(e.serieVelocidad),
          'velocidadTiempo': _serie(e.serieVelocidadTiempo),
          'altitud': _serie(e.serieAltitud),
          'altitudTiempo': _serie(e.serieAltitudTiempo),
        },
        'parciales': {
          for (final entry in configuraciones.entries)
            entry.key: calcular(entry.value).parciales.map(_parcial).toList(),
        },
      };
      File(
        entrada.path.replaceFirst('.input.json', '.expected.json'),
      ).writeAsStringSync('${jsonEncode(resultado)}\n');
    }
  });
}
