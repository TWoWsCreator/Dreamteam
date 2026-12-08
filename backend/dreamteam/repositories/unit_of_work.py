from .bo3 import Bo3Repository
from .postgres import PostgresRepository
from .series import SeriesRepository
from .team import TeamRepository


class UnitOfWork:
    def __init__(self, connection):
        self.connection = connection
        self.players = PostgresRepository(connection)
        self.team = TeamRepository(connection)
        self.series = SeriesRepository(connection)
        self.bo3 = Bo3Repository(connection)

    def transaction(self):
        return self.connection.transaction()
